/**
 * Dynamic manual developer verification checklist templates.
 * Generates checks based on the selected release type and deployment environment.
 * All manual checks initialize with status 'Pending' and empty verification notes.
 */

const COMMON_MANUAL_CHECKS = [
  {
    key: 'unit_tests_passed',
    name: 'Unit tests passed',
    purpose: 'Confirm automated unit and integration tests pass before deployment.',
    instructions:
      "Run npm test or the project's configured test command and verify the results.",
    critical: true,
    weight: 15,
    remediation:
      'Execute the project test suite locally or in CI and resolve any failing test cases.',
  },
  {
    key: 'application_build_successful',
    name: 'Application build successful',
    purpose: 'Ensure the application compiles and bundles cleanly without build errors.',
    instructions:
      'Run npm run build or the applicable build command and check for errors.',
    critical: true,
    weight: 15,
    remediation:
      'Run the production build command and resolve any compilation, bundling, or syntax errors.',
  },
  {
    key: 'security_review_completed',
    name: 'Security review completed',
    purpose: 'Identify vulnerable dependencies, leaked secrets, or unsafe authorization changes.',
    instructions:
      'Run npm audit where applicable and review security findings.',
    critical: true,
    weight: 15,
    remediation:
      'Run dependency audit tools, patch high/critical vulnerabilities, and verify no secrets are committed.',
  },
  {
    key: 'rollback_plan_prepared',
    name: 'Rollback plan prepared',
    purpose: 'Ensure the team can rapidly restore service if an issue surfaces post-deploy.',
    instructions:
      'Verify that the previous stable version can be restored.',
    critical: true,
    weight: 15,
    remediation:
      'Document rollback steps (previous tag/artifact or database restore procedure) and verify availability.',
  },
  {
    key: 'documentation_reviewed',
    name: 'Documentation reviewed',
    purpose: 'Ensure README, changelog, and operational docs stay accurate for the release.',
    instructions:
      'Verify that documentation reflects the latest changes.',
    critical: false,
    weight: 25,
    remediation:
      'Update README, release notes, or configuration docs to match the changes in this release.',
  },
];

const RELEASE_SPECIFIC_CHECKS = {
  'Feature Release': [
    {
      key: 'feature_functionality_verified',
      name: 'Feature functionality verified',
      purpose: 'Confirm the new feature behaves as specified across expected and edge-case flows.',
      instructions:
        'Test all new feature workflows end-to-end and verify that the new feature works as expected.',
      critical: true,
      weight: 15,
      remediation:
        'Complete functional testing of the new feature against acceptance criteria before deploying.',
    },
  ],
  'Bug Fix': [
    {
      key: 'bug_fix_regression_verified',
      name: 'Bug fix and regression testing verified',
      purpose: 'Confirm the defect is resolved without introducing regressions in related areas.',
      instructions:
        'Reproduce the original defect scenario to verify the bug fix and perform regression testing.',
      critical: true,
      weight: 15,
      remediation:
        'Verify the defect fix against the original reproduction steps and complete regression checks.',
    },
  ],
  'Database Migration': [
    {
      key: 'database_backup_verified',
      name: 'Database backup created and verified',
      purpose: 'Protect production/target data against schema migration errors or data loss.',
      instructions:
        'Create and verify a database backup snapshot and confirm restore integrity before migrating.',
      critical: true,
      weight: 15,
      remediation:
        'Create a fresh database backup snapshot and verify the backup can be restored cleanly.',
    },
  ],
  'Security Patch': [
    {
      key: 'vulnerability_remediation_verified',
      name: 'Vulnerability remediation verified',
      purpose: 'Confirm the targeted security flaw is closed and cannot still be exploited.',
      instructions:
        'Re-test the affected endpoint or dependency and verify that the identified vulnerability has been addressed.',
      critical: true,
      weight: 15,
      remediation:
        'Validate that the security patch eliminates the reported vulnerability without breaking auth or core flows.',
    },
  ],
};

const PRODUCTION_MANUAL_CHECKS = [
  {
    key: 'production_env_config_verified',
    name: 'Production environment configuration verified',
    purpose: 'Prevent outages caused by missing production secrets, wrong DB URIs, or CORS mismatches.',
    instructions:
      'Verify production environment variables, database credentials, API keys, and domain/CORS settings match the release requirements.',
    critical: true,
    weight: 15,
    remediation:
      'Audit all required production environment variables against .env.example before deploying.',
  },
];

/**
 * Generates manual verification checks for a given releaseType and environment.
 * All generated checks initialize with status 'Pending' and empty notes.
 *
 * @param {string} releaseType
 * @param {string} environment
 * @returns {Array<object>}
 */
function generateManualChecklist(releaseType, environment) {
  const specificChecks = RELEASE_SPECIFIC_CHECKS[releaseType];
  if (!specificChecks) {
    throw new Error(`Unsupported releaseType: ${releaseType}`);
  }

  if (!['Development', 'Staging', 'Production'].includes(environment)) {
    throw new Error(`Unsupported environment: ${environment}`);
  }

  const combined = [...COMMON_MANUAL_CHECKS, ...specificChecks];

  if (environment === 'Production') {
    combined.push(...PRODUCTION_MANUAL_CHECKS);
  }

  return combined.map((item) => ({
    key: item.key,
    name: item.name,
    purpose: item.purpose,
    instructions: item.instructions,
    status: 'Pending',
    notes: '',
    critical: item.critical,
    weight: item.weight,
    remediation: item.remediation,
  }));
}

module.exports = {
  COMMON_MANUAL_CHECKS,
  RELEASE_SPECIFIC_CHECKS,
  PRODUCTION_MANUAL_CHECKS,
  generateManualChecklist,
};
