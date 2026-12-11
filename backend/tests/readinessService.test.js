const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { RELEASE_TYPES, ENVIRONMENTS } = require('../models/Release');
const { generateManualChecklist } = require('../services/checklistTemplateService');
const {
  evaluateReleaseReadiness,
  checkApprovalEligibility,
} = require('../services/readinessService');
const { evaluateRepositoryFiles } = require('../services/githubScannerService');

describe('DeployGuard Templates & Hybrid Readiness Scoring', () => {
  it('generates release-type and production-specific manual checks and makes GO/REVIEW/NO-GO reachable', () => {
    const sampleAutomatedPassed = evaluateRepositoryFiles({
      owner: 'acme',
      repo: 'service',
      defaultBranch: 'main',
      filePaths: ['README.md', '.gitignore', 'package.json', '.env.example'],
    });

    const onlyRepoAccessible = evaluateRepositoryFiles({
      owner: 'acme',
      repo: 'service',
      defaultBranch: 'main',
      filePaths: [],
    });

    for (const releaseType of RELEASE_TYPES) {
      for (const environment of ENVIRONMENTS) {
        const manualChecks = generateManualChecklist(releaseType, environment);

        // Production must include production environment config check
        const hasProdCheck = manualChecks.some(
          (c) => c.key === 'production_env_config_verified'
        );
        assert.equal(hasProdCheck, environment === 'Production');

        for (const check of manualChecks) {
          assert.equal(check.status, 'Pending');
          assert.ok(check.purpose.length > 0);
          assert.ok(check.instructions.length > 0);
          assert.ok(check.weight > 0);
        }

        // 1. All manual Pending -> NO-GO
        const nogoEval = evaluateReleaseReadiness({
          automatedChecks: sampleAutomatedPassed,
          manualChecks,
          scanStatus: 'Success',
          commitSha: 'sha123',
        });
        assert.equal(nogoEval.decision, 'NO-GO');
        assert.equal(nogoEval.riskLevel, 'High');

        // 2. Only critical automated + critical manual Passed -> REVIEW (< 80%)
        const reviewManual = manualChecks.map((c) => ({
          ...c,
          status: c.critical ? 'Passed' : 'Pending',
        }));
        const reviewEval = evaluateReleaseReadiness({
          automatedChecks: onlyRepoAccessible,
          manualChecks: reviewManual,
          scanStatus: 'Success',
          commitSha: 'sha123',
        });
        assert.equal(reviewEval.criticalBlockers.length, 0);
        assert.ok(
          reviewEval.readinessScore < 80,
          `Expected REVIEW score < 80 for ${releaseType} + ${environment}, got ${reviewEval.readinessScore}`
        );
        assert.equal(reviewEval.decision, 'REVIEW');
        assert.equal(reviewEval.riskLevel, 'Medium');

        // 3. All checks Passed -> GO (100%)
        const allManualPassed = manualChecks.map((c) => ({ ...c, status: 'Passed' }));
        const goEval = evaluateReleaseReadiness({
          automatedChecks: sampleAutomatedPassed,
          manualChecks: allManualPassed,
          scanStatus: 'Success',
          commitSha: 'sha123',
        });
        assert.equal(goEval.readinessScore, 100);
        assert.equal(goEval.decision, 'GO');
        assert.equal(goEval.riskLevel, 'Low');
      }
    }
  });

  it('forces NO-GO when no successful scan exists or when an Unavailable/Failed critical check is present', () => {
    const manualAllPassed = [
      {
        key: 'unit',
        name: 'Unit tests passed',
        status: 'Passed',
        critical: true,
        weight: 80,
        remediation: 'r',
      },
      {
        key: 'doc',
        name: 'Docs',
        status: 'Passed',
        critical: false,
        weight: 20,
        remediation: 'r',
      },
    ];

    const noScanResult = evaluateReleaseReadiness({
      automatedChecks: [
        {
          key: 'repo_accessibility',
          name: 'Repository accessibility',
          status: 'Unavailable',
          critical: true,
          weight: 15,
          reason: 'Rate limited',
          recommendation: 'Retry',
        },
      ],
      manualChecks: manualAllPassed,
      scanStatus: 'Unavailable',
      commitSha: null,
      scanError: 'Rate limited',
    });

    assert.equal(noScanResult.decision, 'NO-GO');
    assert.equal(noScanResult.hasSuccessfulScan, false);
    assert.ok(noScanResult.readinessScore >= 80);
  });

  it('enforces approval eligibility rules independently', () => {
    const eligible = {
      approved: false,
      scanStatus: 'Success',
      commitSha: 'abc123',
      automatedChecks: [
        {
          key: 'repo',
          name: 'Repository accessibility',
          status: 'Passed',
          critical: true,
          weight: 20,
          reason: 'ok',
          recommendation: 'none',
        },
      ],
      manualChecks: [
        {
          key: 'tests',
          name: 'Unit tests passed',
          status: 'Passed',
          critical: true,
          weight: 80,
          remediation: 'r',
        },
      ],
    };

    assert.equal(checkApprovalEligibility(eligible).eligible, true);
    assert.equal(checkApprovalEligibility({ ...eligible, approved: true }).eligible, false);
    assert.equal(checkApprovalEligibility({ ...eligible, commitSha: null }).eligible, false);
  });
});
