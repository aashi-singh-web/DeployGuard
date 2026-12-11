require('dotenv').config();

const { connectDatabase, disconnectDatabase } = require('../config/db');
const { Release } = require('../models/Release');
const { scanGitHubRepository } = require('../services/githubScannerService');
const { generateManualChecklist } = require('../services/checklistTemplateService');
const { applyAssessmentToRelease } = require('../services/readinessService');

async function seedReleases() {
  await connectDatabase();

  const existingCount = await Release.countDocuments();
  if (existingCount > 0) {
    console.log(`Database already has ${existingCount} release(s). Skipping seed.`);
    await disconnectDatabase();
    return;
  }

  // Scan real public GitHub repositories for authentic initial seed records
  const sampleSpecs = [
    {
      projectName: 'Express Framework',
      repoUrl: 'https://github.com/expressjs/express',
      version: 'v5.0.0',
      description: 'Production release readiness assessment for Express web server.',
      releaseType: 'Feature Release',
      environment: 'Production',
      manualMode: 'all_passed_and_approved',
    },
    {
      projectName: 'Axios HTTP Client',
      repoUrl: 'https://github.com/axios/axios',
      version: 'v1.8.0-rc1',
      description: 'Security patch validation on Staging prior to rollout.',
      releaseType: 'Security Patch',
      environment: 'Staging',
      manualMode: 'critical_only',
    },
    {
      projectName: 'Billing Ledger Service',
      repoUrl: 'https://github.com/octocat/Hello-World',
      version: 'v2.1.0',
      description: 'Database partitioning migration awaiting backup and test verification.',
      releaseType: 'Database Migration',
      environment: 'Production',
      manualMode: 'all_pending',
    },
  ];

  const releases = [];
  for (const spec of sampleSpecs) {
    const scan = await scanGitHubRepository(spec.repoUrl);
    const manualChecks = generateManualChecklist(spec.releaseType, spec.environment).map(
      (check) => {
        if (spec.manualMode === 'all_passed_and_approved') {
          return { ...check, status: 'Passed', notes: 'Verified during release review.' };
        }
        if (spec.manualMode === 'critical_only' && check.critical) {
          return { ...check, status: 'Passed', notes: 'Critical gate verified.' };
        }
        return check;
      }
    );

    const doc = new Release({
      projectName: spec.projectName,
      repoUrl: scan.canonicalUrl,
      repoOwner: scan.owner,
      repoName: scan.repo,
      defaultBranch: scan.defaultBranch,
      version: spec.version,
      description: spec.description,
      releaseType: spec.releaseType,
      environment: spec.environment,
      automatedChecks: scan.automatedChecks,
      manualChecks,
      scanStatus: scan.scanStatus,
      scanError: scan.scanError,
      commitSha: scan.commitSha,
      scannedAt: scan.scannedAt,
    });

    applyAssessmentToRelease(doc);

    if (spec.manualMode === 'all_passed_and_approved' && doc.decision === 'GO') {
      doc.approved = true;
      doc.approvedAt = new Date();
    }

    releases.push(doc);
  }

  await Release.insertMany(releases);
  console.log('Seeded 3 DeployGuard sample releases into MongoDB.');
  await disconnectDatabase();
}

seedReleases().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await disconnectDatabase();
  process.exit(1);
});
