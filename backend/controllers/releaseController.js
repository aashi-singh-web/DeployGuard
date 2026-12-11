const { Release, RELEASE_TYPES, ENVIRONMENTS, DECISIONS } = require('../models/Release');
const {
  AUTOMATED_CHECK_DEFINITIONS,
  scanGitHubRepository,
} = require('../services/githubScannerService');
const { generateManualChecklist } = require('../services/checklistTemplateService');
const {
  applyAssessmentToRelease,
  checkApprovalEligibility,
  formatReleaseResponse,
} = require('../services/readinessService');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Applies automated GitHub scan metadata and checks onto a Release document.
 * Resets manual check statuses to 'Pending' if the scanned commit SHA changed
 * compared to a previously recorded commit SHA before approval.
 *
 * @param {object} release
 * @param {object} scanResult
 * @returns {boolean} true if manual verification statuses were reset due to commit change
 */
function applyScanResultToRelease(release, scanResult) {
  const previousCommitSha = release.commitSha;
  const newCommitSha = scanResult.commitSha;

  const commitChanged =
    Boolean(previousCommitSha) &&
    Boolean(newCommitSha) &&
    previousCommitSha !== newCommitSha;

  release.repoUrl = scanResult.canonicalUrl;
  release.repoOwner = scanResult.owner;
  release.repoName = scanResult.repo;
  release.defaultBranch = scanResult.defaultBranch;
  release.commitSha = scanResult.commitSha;
  release.scannedAt = scanResult.scannedAt;
  release.scanStatus = scanResult.scanStatus;
  release.scanError = scanResult.scanError;
  release.automatedChecks = scanResult.automatedChecks;

  if (commitChanged) {
    for (const check of release.manualChecks) {
      check.status = 'Pending';
    }
  }

  return commitChanged;
}

/**
 * GET /api/releases/stats
 * Aggregated dashboard metrics across all releases.
 */
const getDashboardStats = asyncHandler(async (req, res) => {
  const releases = await Release.find().lean();

  const totalReleases = releases.length;
  let approvedReleases = 0;
  let blockedReleases = 0;
  let reviewReleases = 0;
  let goReleases = 0;
  let totalScore = 0;

  for (const release of releases) {
    if (release.approved) approvedReleases += 1;
    if (release.decision === 'NO-GO') blockedReleases += 1;
    if (release.decision === 'REVIEW') reviewReleases += 1;
    if (release.decision === 'GO') goReleases += 1;
    totalScore += Number(release.readinessScore) || 0;
  }

  const averageReadinessScore =
    totalReleases > 0 ? Math.round((totalScore / totalReleases) * 100) / 100 : 0;

  res.status(200).json({
    success: true,
    data: {
      totalReleases,
      approvedReleases,
      blockedReleases,
      reviewReleases,
      goReleases,
      averageReadinessScore,
    },
  });
});

/**
 * GET /api/releases/templates/preview?releaseType=...&environment=...
 * Previews automated + manual checks that will be evaluated for a release configuration.
 */
const previewChecklistTemplate = asyncHandler(async (req, res, next) => {
  const { releaseType, environment } = req.query;

  if (!releaseType || !RELEASE_TYPES.includes(releaseType)) {
    return next(
      new ApiError(400, `releaseType must be one of: ${RELEASE_TYPES.join(', ')}`)
    );
  }
  if (!environment || !ENVIRONMENTS.includes(environment)) {
    return next(
      new ApiError(400, `environment must be one of: ${ENVIRONMENTS.join(', ')}`)
    );
  }

  const automatedChecks = AUTOMATED_CHECK_DEFINITIONS.map((def) => ({
    key: def.key,
    name: def.name,
    critical: def.critical,
    weight: def.weight,
  }));
  const manualChecks = generateManualChecklist(releaseType, environment);

  const totalWeight =
    automatedChecks.reduce((sum, c) => sum + c.weight, 0) +
    manualChecks.reduce((sum, c) => sum + c.weight, 0);

  return res.status(200).json({
    success: true,
    data: {
      releaseType,
      environment,
      automatedChecks,
      manualChecks,
      totalChecks: automatedChecks.length + manualChecks.length,
      totalWeight,
    },
  });
});

/**
 * GET /api/releases
 * Lists releases with optional search and filter query parameters.
 */
const listReleases = asyncHandler(async (req, res, next) => {
  const { search, environment, releaseType, decision, approved } = req.query;
  const query = {};

  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { projectName: pattern },
      { repoOwner: pattern },
      { repoName: pattern },
      { version: pattern },
    ];
  }

  if (environment && environment !== 'All') {
    if (!ENVIRONMENTS.includes(environment)) {
      return next(new ApiError(400, `Invalid environment filter: ${environment}`));
    }
    query.environment = environment;
  }

  if (releaseType && releaseType !== 'All') {
    if (!RELEASE_TYPES.includes(releaseType)) {
      return next(new ApiError(400, `Invalid releaseType filter: ${releaseType}`));
    }
    query.releaseType = releaseType;
  }

  if (decision && decision !== 'All') {
    if (!DECISIONS.includes(decision)) {
      return next(new ApiError(400, `Invalid decision filter: ${decision}`));
    }
    query.decision = decision;
  }

  if (approved === 'true' || approved === 'false') {
    query.approved = approved === 'true';
  }

  const releases = await Release.find(query).sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    count: releases.length,
    data: releases.map(formatReleaseResponse),
  });
});

/**
 * GET /api/releases/:id
 * Retrieves a single release with automated scan results, manual checks, and assessment.
 */
const getReleaseById = asyncHandler(async (req, res, next) => {
  const release = await Release.findById(req.params.id);
  if (!release) {
    return next(new ApiError(404, 'Release not found'));
  }

  return res.status(200).json({
    success: true,
    data: formatReleaseResponse(release),
  });
});

/**
 * POST /api/releases
 * Validates inputs, performs real automated GitHub repository checks,
 * generates the dynamic manual verification checklist, and persists the release.
 */
const createRelease = asyncHandler(async (req, res) => {
  const {
    projectName,
    repoUrl,
    version,
    description = '',
    releaseType,
    environment,
  } = req.body;

  const scanResult = await scanGitHubRepository(repoUrl);
  const manualChecks = generateManualChecklist(releaseType, environment);

  const release = new Release({
    projectName: projectName.trim(),
    repoUrl: scanResult.canonicalUrl,
    repoOwner: scanResult.owner,
    repoName: scanResult.repo,
    defaultBranch: scanResult.defaultBranch,
    version: version.trim(),
    description: description.trim(),
    releaseType,
    environment,
    automatedChecks: scanResult.automatedChecks,
    manualChecks,
    scanStatus: scanResult.scanStatus,
    scanError: scanResult.scanError,
    commitSha: scanResult.commitSha,
    scannedAt: scanResult.scannedAt,
  });

  applyAssessmentToRelease(release);
  await release.save();

  res.status(201).json({
    success: true,
    message:
      scanResult.scanStatus === 'Success'
        ? 'Repository scanned and manual verification checklist generated.'
        : 'Release created; automated repository scan requires attention.',
    data: formatReleaseResponse(release),
  });
});

/**
 * POST /api/releases/:id/rescan
 * Re-runs the GitHub REST API scan on an unapproved release.
 * If the scanned commit SHA changed, resets manual verification statuses to Pending.
 */
const rescanReleaseRepository = asyncHandler(async (req, res, next) => {
  const release = await Release.findById(req.params.id);
  if (!release) {
    return next(new ApiError(404, 'Release not found'));
  }

  if (release.approved) {
    return next(
      new ApiError(409, 'Approved releases are read-only and cannot be rescanned.')
    );
  }

  const scanResult = await scanGitHubRepository(release.repoUrl);
  const manualChecksReset = applyScanResultToRelease(release, scanResult);

  applyAssessmentToRelease(release);
  await release.save();

  let message = 'Repository rescanned successfully.';
  if (manualChecksReset) {
    message =
      'New commit detected on default branch. Manual verification statuses were reset to Pending for re-verification.';
  } else if (scanResult.scanStatus !== 'Success') {
    message = `Repository rescan completed with status: ${scanResult.scanStatus}.`;
  }

  return res.status(200).json({
    success: true,
    manualChecksReset,
    message,
    data: formatReleaseResponse(release),
  });
});

/**
 * PUT /api/releases/:id
 * Updates metadata of an unapproved release.
 * Re-scans if repoUrl changed; regenerates manual checklist if releaseType or environment changed.
 */
const updateRelease = asyncHandler(async (req, res, next) => {
  const release = await Release.findById(req.params.id);
  if (!release) {
    return next(new ApiError(404, 'Release not found'));
  }

  if (release.approved) {
    return next(
      new ApiError(409, 'Approved releases are read-only and cannot be edited.')
    );
  }

  const { projectName, repoUrl, version, description, releaseType, environment } =
    req.body;

  if (projectName !== undefined) release.projectName = projectName.trim();
  if (version !== undefined) release.version = version.trim();
  if (description !== undefined) release.description = description.trim();

  const nextType = releaseType ?? release.releaseType;
  const nextEnv = environment ?? release.environment;
  const checklistChanged =
    nextType !== release.releaseType || nextEnv !== release.environment;

  release.releaseType = nextType;
  release.environment = nextEnv;

  if (checklistChanged) {
    release.manualChecks = generateManualChecklist(nextType, nextEnv);
  }

  if (repoUrl !== undefined && repoUrl.trim() !== release.repoUrl) {
    const scanResult = await scanGitHubRepository(repoUrl);
    applyScanResultToRelease(release, scanResult);
  }

  applyAssessmentToRelease(release);
  await release.save();

  return res.status(200).json({
    success: true,
    message: 'Release updated successfully.',
    data: formatReleaseResponse(release),
  });
});

/**
 * DELETE /api/releases/:id
 * Deletes an unapproved release. Approved releases are read-only and cannot be deleted.
 */
const deleteRelease = asyncHandler(async (req, res, next) => {
  const release = await Release.findById(req.params.id);
  if (!release) {
    return next(new ApiError(404, 'Release not found'));
  }

  if (release.approved) {
    return next(
      new ApiError(409, 'Approved releases are read-only and cannot be deleted.')
    );
  }

  await release.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Release deleted successfully.',
  });
});

/**
 * PATCH /api/releases/:id/manual/:itemId
 * Updates a manual verification check's status and/or optional verification notes,
 * then recalculates readiness on the backend.
 */
const updateManualCheck = asyncHandler(async (req, res, next) => {
  const release = await Release.findById(req.params.id);
  if (!release) {
    return next(new ApiError(404, 'Release not found'));
  }

  if (release.approved) {
    return next(
      new ApiError(
        409,
        'Approved releases are read-only; manual verification cannot be modified.'
      )
    );
  }

  const item = release.manualChecks.id(req.params.itemId);
  if (!item) {
    return next(new ApiError(404, 'Manual check item not found'));
  }

  if (req.body.status !== undefined) {
    item.status = req.body.status;
  }
  if (req.body.notes !== undefined) {
    item.notes = req.body.notes.trim();
  }

  applyAssessmentToRelease(release);
  await release.save();

  return res.status(200).json({
    success: true,
    message: `Updated "${item.name}".`,
    data: formatReleaseResponse(release),
  });
});

/**
 * POST /api/releases/:id/approve
 * Independently validates GO readiness conditions on the backend and marks the release approved & read-only.
 */
const approveRelease = asyncHandler(async (req, res, next) => {
  const release = await Release.findById(req.params.id);
  if (!release) {
    return next(new ApiError(404, 'Release not found'));
  }

  const eligibility = checkApprovalEligibility(release);
  if (!eligibility.eligible) {
    return next(new ApiError(409, eligibility.reason));
  }

  applyAssessmentToRelease(release);
  release.approved = true;
  release.approvedAt = new Date();
  await release.save();

  return res.status(200).json({
    success: true,
    message: 'Release approved for deployment and locked as read-only.',
    data: formatReleaseResponse(release),
  });
});

module.exports = {
  getDashboardStats,
  previewChecklistTemplate,
  listReleases,
  getReleaseById,
  createRelease,
  rescanReleaseRepository,
  updateRelease,
  deleteRelease,
  updateManualCheck,
  approveRelease,
};
