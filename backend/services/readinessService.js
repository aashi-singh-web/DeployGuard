/**
 * Hybrid readiness calculation service combining automated GitHub scan checks
 * and manual developer verification checks.
 *
 * Formula:
 *   Readiness Score = (Total weight of passed checks / Total weight of all checks) * 100
 *
 * Decision rules:
 *   - NO-GO:  Any critical check is Failed, Pending, or Unavailable, OR no successful repository scan exists.
 *   - REVIEW: All critical checks have passed and a successful scan exists, but readiness score < 80%.
 *   - GO:     All critical checks have passed, a successful scan exists, and readiness score >= 80%.
 */

const DECISION_TO_RISK = {
  GO: 'Low',
  REVIEW: 'Medium',
  'NO-GO': 'High',
};

/**
 * Evaluates hybrid readiness across automated and manual checks.
 *
 * @param {object} params
 * @param {Array<object>} [params.automatedChecks]
 * @param {Array<object>} [params.manualChecks]
 * @param {string} [params.scanStatus]
 * @param {string|null} [params.commitSha]
 * @param {string|null} [params.scanError]
 * @returns {object}
 */
function evaluateReleaseReadiness({
  automatedChecks = [],
  manualChecks = [],
  scanStatus = 'Unavailable',
  commitSha = null,
  scanError = null,
}) {
  const allChecks = [
    ...automatedChecks.map((item) => ({
      id: item._id ? String(item._id) : item.key,
      key: item.key,
      source: 'Automated',
      name: item.name,
      status: item.status,
      critical: Boolean(item.critical),
      weight: Number(item.weight) || 0,
      recommendation: item.recommendation,
      reason: item.reason,
    })),
    ...manualChecks.map((item) => ({
      id: item._id ? String(item._id) : item.key,
      key: item.key,
      source: 'Manual',
      name: item.name,
      status: item.status,
      critical: Boolean(item.critical),
      weight: Number(item.weight) || 0,
      recommendation: item.remediation,
      reason: item.status === 'Failed' ? 'Manual verification marked Failed.' : 'Manual verification is still Pending.',
    })),
  ];

  let totalWeight = 0;
  let passedWeight = 0;
  const criticalBlockers = [];
  const recommendations = [];

  for (const check of allChecks) {
    totalWeight += check.weight;

    if (check.status === 'Passed') {
      passedWeight += check.weight;
      continue;
    }

    const detail = {
      id: check.id,
      key: check.key,
      source: check.source,
      name: check.name,
      status: check.status,
      critical: check.critical,
      weight: check.weight,
      reason: check.reason,
      recommendation: check.recommendation,
    };

    if (check.critical) {
      criticalBlockers.push(detail);
    }

    recommendations.push(detail);
  }

  const rawScore = totalWeight > 0 ? (passedWeight / totalWeight) * 100 : 0;
  const readinessScore = Math.round(rawScore * 100) / 100;
  const hasSuccessfulScan = scanStatus === 'Success' && Boolean(commitSha);

  let decision = 'GO';
  if (!hasSuccessfulScan || criticalBlockers.length > 0) {
    decision = 'NO-GO';
  } else if (readinessScore < 80) {
    decision = 'REVIEW';
  }

  // Sort recommendations so critical items and Failed/Unavailable checks appear first
  const statusPriority = { Failed: 0, Unavailable: 1, Pending: 2 };
  recommendations.sort((a, b) => {
    if (a.critical !== b.critical) return a.critical ? -1 : 1;
    const pA = statusPriority[a.status] ?? 3;
    const pB = statusPriority[b.status] ?? 3;
    if (pA !== pB) return pA - pB;
    return b.weight - a.weight;
  });

  if (!hasSuccessfulScan && scanError && recommendations.length === 0) {
    recommendations.unshift({
      id: 'scan_required',
      key: 'scan_required',
      source: 'Automated',
      name: 'Repository scan required',
      status: scanStatus || 'Unavailable',
      critical: true,
      weight: 0,
      reason: scanError,
      recommendation: 'Ensure the public GitHub repository is reachable and click Rescan Repository.',
    });
  }

  return {
    totalWeight,
    passedWeight,
    readinessScore,
    hasSuccessfulScan,
    decision,
    riskLevel: DECISION_TO_RISK[decision],
    criticalBlockers,
    recommendations,
  };
}

/**
 * Synchronizes computed readiness fields onto a Release document.
 */
function applyAssessmentToRelease(release) {
  const evaluation = evaluateReleaseReadiness({
    automatedChecks: release.automatedChecks,
    manualChecks: release.manualChecks,
    scanStatus: release.scanStatus,
    commitSha: release.commitSha,
    scanError: release.scanError,
  });

  release.readinessScore = evaluation.readinessScore;
  release.decision = evaluation.decision;
  release.riskLevel = evaluation.riskLevel;
  return evaluation;
}

/**
 * Independently validates whether a release can be approved.
 */
function checkApprovalEligibility(release) {
  if (release.approved) {
    return {
      eligible: false,
      reason: 'Release has already been approved and is read-only.',
    };
  }

  const evaluation = evaluateReleaseReadiness({
    automatedChecks: release.automatedChecks,
    manualChecks: release.manualChecks,
    scanStatus: release.scanStatus,
    commitSha: release.commitSha,
    scanError: release.scanError,
  });

  if (!evaluation.hasSuccessfulScan) {
    return {
      eligible: false,
      reason: 'Cannot approve release without a successful automated GitHub repository scan.',
    };
  }

  if (evaluation.criticalBlockers.length > 0) {
    const names = evaluation.criticalBlockers.map((b) => b.name).join(', ');
    return {
      eligible: false,
      reason: `Cannot approve NO-GO release. Resolve critical blockers first: ${names}.`,
    };
  }

  if (evaluation.readinessScore < 80) {
    return {
      eligible: false,
      reason: `Cannot approve release in REVIEW state. Readiness score is ${evaluation.readinessScore}% (minimum 80% required).`,
    };
  }

  return { eligible: true, reason: null };
}

/**
 * Formats a release document with computed assessment insights for API responses.
 */
function formatReleaseResponse(releaseDoc) {
  const plain =
    typeof releaseDoc.toObject === 'function' ? releaseDoc.toObject() : { ...releaseDoc };

  const evaluation = evaluateReleaseReadiness({
    automatedChecks: plain.automatedChecks,
    manualChecks: plain.manualChecks,
    scanStatus: plain.scanStatus,
    commitSha: plain.commitSha,
    scanError: plain.scanError,
  });

  const eligibility = checkApprovalEligibility(plain);

  return {
    ...plain,
    readinessScore: evaluation.readinessScore,
    decision: evaluation.decision,
    riskLevel: evaluation.riskLevel,
    assessment: {
      totalWeight: evaluation.totalWeight,
      passedWeight: evaluation.passedWeight,
      hasSuccessfulScan: evaluation.hasSuccessfulScan,
      criticalBlockersCount: evaluation.criticalBlockers.length,
      criticalBlockers: evaluation.criticalBlockers,
      recommendations: evaluation.recommendations,
      canApprove: eligibility.eligible,
      approvalBlockReason: eligibility.reason,
    },
  };
}

module.exports = {
  evaluateReleaseReadiness,
  applyAssessmentToRelease,
  checkApprovalEligibility,
  formatReleaseResponse,
};
