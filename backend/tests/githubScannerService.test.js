const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseGitHubUrl,
  evaluateRepositoryFiles,
  scanGitHubRepository,
} = require('../services/githubScannerService');

function mockJsonResponse(status, body, headersMap = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (key) => headersMap[key.toLowerCase()] ?? null,
    },
    json: async () => body,
  };
}

describe('GitHub Repository Scanner Service', () => {
  it('parses valid GitHub repository URLs and rejects invalid URLs', () => {
    assert.deepEqual(parseGitHubUrl('https://github.com/expressjs/express'), {
      owner: 'expressjs',
      repo: 'express',
      canonicalUrl: 'https://github.com/expressjs/express',
    });

    assert.deepEqual(parseGitHubUrl('https://github.com/octocat/Hello-World.git/'), {
      owner: 'octocat',
      repo: 'Hello-World',
      canonicalUrl: 'https://github.com/octocat/Hello-World',
    });

    assert.throws(() => parseGitHubUrl('not-a-url'));
    assert.throws(() => parseGitHubUrl('https://gitlab.com/user/repo'));
    assert.throws(() => parseGitHubUrl('https://github.com/only-owner'));
    assert.throws(() => parseGitHubUrl('https://github.com/owner/repo/tree/main'));
  });

  it('evaluates the 5 automated checks including root, client, and server directories', () => {
    const checks = evaluateRepositoryFiles({
      owner: 'acme',
      repo: 'app',
      defaultBranch: 'main',
      filePaths: [
        'src/index.js',
        '.gitignore',
        'client/package.json',
        'server/.env.example',
      ],
    });

    assert.equal(checks.length, 5);
    const byKey = Object.fromEntries(checks.map((c) => [c.key, c]));

    assert.equal(byKey.repo_accessibility.status, 'Passed');
    assert.equal(byKey.repo_accessibility.critical, true);

    assert.equal(byKey.readme_availability.status, 'Failed');
    assert.equal(
      byKey.readme_availability.recommendation,
      'Add a README.md containing project documentation and setup instructions.'
    );

    assert.equal(byKey.gitignore_availability.status, 'Passed');
    assert.equal(byKey.package_configuration.status, 'Passed');
    assert.ok(byKey.package_configuration.reason.includes('client/'));

    assert.equal(byKey.env_template.status, 'Passed');
    assert.ok(byKey.env_template.reason.includes('server/'));

    // Also verifies case-insensitive root README matching (e.g. Readme.md)
    const caseChecks = evaluateRepositoryFiles({
      owner: 'expressjs',
      repo: 'express',
      defaultBranch: 'master',
      filePaths: ['Readme.md'],
    });
    assert.equal(caseChecks[1].status, 'Passed');
    assert.ok(caseChecks[1].reason.includes('Readme.md'));
  });

  it('handles successful GitHub REST API scan, 404 inaccessible repo, rate limit, and network errors', async () => {
    // 1. Successful scan
    const successFetch = async (url) => {
      if (url.endsWith('/repos/acme/web')) {
        return mockJsonResponse(200, { private: false, default_branch: 'main' });
      }
      if (url.includes('/branches/main')) {
        return mockJsonResponse(200, {
          commit: {
            sha: 'abc1234567890def',
            commit: { tree: { sha: 'tree999' } },
          },
        });
      }
      if (url.includes('/git/trees/tree999')) {
        return mockJsonResponse(200, {
          tree: [
            { type: 'blob', path: 'README.md' },
            { type: 'blob', path: 'package.json' },
          ],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const okScan = await scanGitHubRepository('https://github.com/acme/web', successFetch);
    assert.equal(okScan.scanStatus, 'Success');
    assert.equal(okScan.commitSha, 'abc1234567890def');
    assert.equal(okScan.defaultBranch, 'main');
    assert.equal(okScan.automatedChecks.length, 5);

    // 2. 404 inaccessible repository
    const notFoundFetch = async () => mockJsonResponse(404, { message: 'Not Found' });
    const failedScan = await scanGitHubRepository(
      'https://github.com/acme/private-or-missing',
      notFoundFetch
    );
    assert.equal(failedScan.scanStatus, 'Failed');
    assert.equal(failedScan.commitSha, null);
    assert.equal(failedScan.automatedChecks[0].status, 'Failed');
    assert.equal(failedScan.automatedChecks[1].status, 'Unavailable');

    // 3. Rate limit 403
    const rateLimitFetch = async () =>
      mockJsonResponse(
        403,
        { message: 'API rate limit exceeded' },
        { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' }
      );
    const rateLimitedScan = await scanGitHubRepository(
      'https://github.com/acme/web',
      rateLimitFetch
    );
    assert.equal(rateLimitedScan.scanStatus, 'Unavailable');
    assert.equal(rateLimitedScan.automatedChecks[0].status, 'Unavailable');

    // 4. Network error
    const networkFailFetch = async () => {
      throw new Error('ECONNRESET');
    };
    const networkScan = await scanGitHubRepository(
      'https://github.com/acme/web',
      networkFailFetch
    );
    assert.equal(networkScan.scanStatus, 'Unavailable');
    assert.ok(networkScan.scanError.includes('ECONNRESET'));
  });
});
