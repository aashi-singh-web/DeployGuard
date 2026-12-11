/**
 * Real GitHub REST API repository scanner.
 * Inspects a public GitHub repository's default branch and evaluates exactly five checks:
 *   1. Repository accessibility (Critical)
 *   2. README availability (Optional)
 *   3. Gitignore availability (Optional)
 *   4. Package configuration in root, client, or server (Optional)
 *   5. Environment template (.env.example) in root, client, or server (Optional)
 */

const GITHUB_API_BASE = 'https://api.github.com';
const REQUEST_TIMEOUT_MS = 10000;

const AUTOMATED_CHECK_DEFINITIONS = [
  {
    key: 'repo_accessibility',
    name: 'Repository accessibility',
    critical: true,
    weight: 15,
    defaultRecommendation:
      'Ensure the GitHub repository URL is accurate and the repository is publicly accessible.',
  },
  {
    key: 'readme_availability',
    name: 'README availability',
    critical: false,
    weight: 10,
    defaultRecommendation:
      'Add a README.md containing project documentation and setup instructions.',
  },
  {
    key: 'gitignore_availability',
    name: 'Gitignore availability',
    critical: false,
    weight: 10,
    defaultRecommendation:
      'Add a .gitignore file to exclude node_modules, .env secrets, and build artifacts.',
  },
  {
    key: 'package_configuration',
    name: 'Package configuration',
    critical: false,
    weight: 10,
    defaultRecommendation:
      'Add a package.json file in the root, client, or server directory.',
  },
  {
    key: 'env_template',
    name: 'Environment template',
    critical: false,
    weight: 10,
    defaultRecommendation:
      'Add a .env.example file in the root, client, or server directory documenting required environment variables.',
  },
];

/**
 * Parses and validates a public GitHub repository URL.
 * Accepts https://github.com/owner/repo (with optional trailing slash or .git).
 *
 * @param {string} rawUrl
 * @returns {{ owner: string, repo: string, canonicalUrl: string }}
 */
function parseGitHubUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('GitHub repository URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Expected https://github.com/<owner>/<repo>.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('GitHub URL must use http or https protocol.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new Error('URL must point to github.com.');
  }

  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length < 2) {
    throw new Error(
      'GitHub URL must include both owner and repository name (https://github.com/<owner>/<repo>).'
    );
  }

  if (segments.length > 2) {
    throw new Error(
      'Provide the root repository URL (https://github.com/<owner>/<repo>) without subpaths.'
    );
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  const validSegmentPattern = /^[A-Za-z0-9_.-]+$/;
  if (!validSegmentPattern.test(owner) || !validSegmentPattern.test(repo) || !repo) {
    throw new Error('GitHub owner or repository name contains invalid characters.');
  }

  return {
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

/**
 * Builds standard GitHub REST API headers.
 */
function buildGitHubHeaders() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DeployGuard-Readiness-Analyzer',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }

  return headers;
}

/**
 * Performs a timed fetch request to the GitHub REST API.
 */
async function githubFetch(url, fetchImpl = fetch) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: buildGitHubHeaders(),
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Formats an unavailable/failed scan result across all five checks.
 */
function buildUnavailableChecks(accessibilityStatus, accessibilityReason, fileReason, recommendationOverride) {
  return AUTOMATED_CHECK_DEFINITIONS.map((def) => {
    if (def.key === 'repo_accessibility') {
      return {
        key: def.key,
        name: def.name,
        status: accessibilityStatus,
        reason: accessibilityReason,
        recommendation: recommendationOverride || def.defaultRecommendation,
        critical: def.critical,
        weight: def.weight,
      };
    }

    return {
      key: def.key,
      name: def.name,
      status: 'Unavailable',
      reason: fileReason,
      recommendation: def.defaultRecommendation,
      critical: def.critical,
      weight: def.weight,
    };
  });
}

/**
 * Evaluates the five automated checks against repository metadata and tree file paths.
 */
function evaluateRepositoryFiles({ owner, repo, defaultBranch, filePaths }) {
  const pathSet = new Set(filePaths);

  const readmeFile = filePaths.find((p) => p.toLowerCase() === 'readme.md') || null;
  const hasReadme = Boolean(readmeFile);
  const hasGitignore = pathSet.has('.gitignore');

  const packageLocations = ['package.json', 'client/package.json', 'server/package.json'].filter(
    (candidate) => pathSet.has(candidate)
  );
  const envLocations = ['.env.example', 'client/.env.example', 'server/.env.example'].filter(
    (candidate) => pathSet.has(candidate)
  );

  const formatLocations = (paths) =>
    paths.map((p) => (p.includes('/') ? `${p.split('/')[0]}/` : 'root')).join(', ');

  return [
    {
      key: 'repo_accessibility',
      name: 'Repository accessibility',
      status: 'Passed',
      reason: `Repository ${owner}/${repo} exists and is publicly accessible (default branch: ${defaultBranch}).`,
      recommendation: 'No action required.',
      critical: true,
      weight: 15,
    },
    {
      key: 'readme_availability',
      name: 'README availability',
      status: hasReadme ? 'Passed' : 'Failed',
      reason: hasReadme
        ? `${readmeFile} found in repository root on branch "${defaultBranch}".`
        : `README.md was not found in repository root on branch "${defaultBranch}".`,
      recommendation: hasReadme
        ? 'No action required.'
        : 'Add a README.md containing project documentation and setup instructions.',
      critical: false,
      weight: 10,
    },
    {
      key: 'gitignore_availability',
      name: 'Gitignore availability',
      status: hasGitignore ? 'Passed' : 'Failed',
      reason: hasGitignore
        ? `.gitignore found in repository root on branch "${defaultBranch}".`
        : `.gitignore was not found in repository root on branch "${defaultBranch}".`,
      recommendation: hasGitignore
        ? 'No action required.'
        : 'Add a .gitignore file to exclude node_modules, .env secrets, and build artifacts.',
      critical: false,
      weight: 10,
    },
    {
      key: 'package_configuration',
      name: 'Package configuration',
      status: packageLocations.length > 0 ? 'Passed' : 'Failed',
      reason:
        packageLocations.length > 0
          ? `Found package.json in: ${formatLocations(packageLocations)}.`
          : 'No package.json found in root, client/, or server/ directory.',
      recommendation:
        packageLocations.length > 0
          ? 'No action required.'
          : 'Add a package.json file in the root, client, or server directory.',
      critical: false,
      weight: 10,
    },
    {
      key: 'env_template',
      name: 'Environment template',
      status: envLocations.length > 0 ? 'Passed' : 'Failed',
      reason:
        envLocations.length > 0
          ? `Found .env.example in: ${formatLocations(envLocations)}.`
          : 'No .env.example found in root, client/, or server/ directory.',
      recommendation:
        envLocations.length > 0
          ? 'No action required.'
          : 'Add a .env.example file in the root, client, or server directory documenting required environment variables.',
      critical: false,
      weight: 10,
    },
  ];
}

/**
 * Checks whether an HTTP 403/429 response is due to GitHub API rate limiting.
 */
function isRateLimitResponse(res, body) {
  const remaining = res.headers?.get?.('x-ratelimit-remaining');
  const msg = String(body?.message || '').toLowerCase();
  return res.status === 429 || (res.status === 403 && (remaining === '0' || msg.includes('rate limit')));
}

/**
 * Scans a public GitHub repository using the GitHub REST API.
 * Never throws for remote/network/rate-limit errors; returns structured scan state instead.
 *
 * @param {string} repoUrl
 * @param {Function} [fetchImpl] - Optional fetch implementation for unit testing
 * @returns {Promise<object>}
 */
async function scanGitHubRepository(repoUrl, fetchImpl = fetch) {
  const { owner, repo, canonicalUrl } = parseGitHubUrl(repoUrl);
  const scannedAt = new Date();

  try {
    // 1. Fetch repository metadata
    const repoRes = await githubFetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}`, fetchImpl);
    const repoBody = await repoRes.json().catch(() => ({}));

    if (isRateLimitResponse(repoRes, repoBody)) {
      const resetUnix = Number(repoRes.headers?.get?.('x-ratelimit-reset'));
      const resetHint = resetUnix
        ? ` Rate limit resets around ${new Date(resetUnix * 1000).toLocaleTimeString()}.`
        : '';
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch: null,
        commitSha: null,
        scannedAt,
        scanStatus: 'Unavailable',
        scanError: `GitHub API rate limit exceeded.${resetHint}`,
        automatedChecks: buildUnavailableChecks(
          'Unavailable',
          `GitHub API rate limit exceeded while checking ${owner}/${repo}.${resetHint}`,
          'File inspection skipped because GitHub API rate limit was exceeded.',
          'Wait for the GitHub API rate limit to reset or configure GITHUB_TOKEN in backend/.env, then click Rescan Repository.'
        ),
      };
    }

    if (repoRes.status === 404 || repoRes.status === 403) {
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch: null,
        commitSha: null,
        scannedAt,
        scanStatus: 'Failed',
        scanError: `Repository ${owner}/${repo} was not found or is private/inaccessible (HTTP ${repoRes.status}).`,
        automatedChecks: buildUnavailableChecks(
          'Failed',
          `Repository ${owner}/${repo} does not exist or is private/inaccessible (HTTP ${repoRes.status}).`,
          'File inspection unavailable because repository could not be accessed.',
          'Verify the GitHub URL is spelled correctly and set repository visibility to Public.'
        ),
      };
    }

    if (!repoRes.ok) {
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch: null,
        commitSha: null,
        scannedAt,
        scanStatus: 'Unavailable',
        scanError: `GitHub API returned unexpected HTTP ${repoRes.status}.`,
        automatedChecks: buildUnavailableChecks(
          'Unavailable',
          `GitHub API returned HTTP ${repoRes.status}: ${repoBody.message || 'Unexpected error'}.`,
          'File inspection unavailable due to GitHub API error.',
          'Retry scanning the repository shortly.'
        ),
      };
    }

    if (repoBody.private === true) {
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch: repoBody.default_branch || null,
        commitSha: null,
        scannedAt,
        scanStatus: 'Failed',
        scanError: `Repository ${owner}/${repo} is private.`,
        automatedChecks: buildUnavailableChecks(
          'Failed',
          `Repository ${owner}/${repo} is private and cannot be scanned publicly.`,
          'File inspection unavailable for private repositories.',
          'Make the repository public before running DeployGuard automated checks.'
        ),
      };
    }

    const defaultBranch = repoBody.default_branch || 'main';

    // 2. Fetch latest commit SHA & tree SHA on the default branch
    const branchRes = await githubFetch(
      `${GITHUB_API_BASE}/repos/${owner}/${repo}/branches/${encodeURIComponent(defaultBranch)}`,
      fetchImpl
    );
    const branchBody = await branchRes.json().catch(() => ({}));

    if (isRateLimitResponse(branchRes, branchBody)) {
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch,
        commitSha: null,
        scannedAt,
        scanStatus: 'Unavailable',
        scanError: 'GitHub API rate limit exceeded while fetching default branch commit.',
        automatedChecks: buildUnavailableChecks(
          'Unavailable',
          'GitHub API rate limit exceeded while reading branch metadata.',
          'File inspection skipped due to GitHub API rate limit.',
          'Wait for rate limit reset or configure GITHUB_TOKEN in backend/.env, then Rescan Repository.'
        ),
      };
    }

    if (!branchRes.ok || !branchBody?.commit?.sha) {
      const reason =
        branchRes.status === 404 || branchRes.status === 409
          ? `Default branch "${defaultBranch}" has no commits yet.`
          : `Unable to read default branch "${defaultBranch}" (HTTP ${branchRes.status}).`;

      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch,
        commitSha: null,
        scannedAt,
        scanStatus: 'Failed',
        scanError: reason,
        automatedChecks: buildUnavailableChecks(
          'Failed',
          reason,
          'File inspection unavailable because no commit exists on the default branch.',
          'Push an initial commit to the default branch and click Rescan Repository.'
        ),
      };
    }

    const commitSha = branchBody.commit.sha;
    const treeSha = branchBody.commit?.commit?.tree?.sha || commitSha;

    // 3. Fetch repository tree paths from default branch
    const treeRes = await githubFetch(
      `${GITHUB_API_BASE}/repos/${owner}/${repo}/git/trees/${treeSha}?recursive=1`,
      fetchImpl
    );
    const treeBody = await treeRes.json().catch(() => ({}));

    if (isRateLimitResponse(treeRes, treeBody)) {
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch,
        commitSha: null,
        scannedAt,
        scanStatus: 'Unavailable',
        scanError: 'GitHub API rate limit exceeded while reading repository tree.',
        automatedChecks: buildUnavailableChecks(
          'Unavailable',
          'GitHub API rate limit exceeded while inspecting repository files.',
          'File inspection skipped due to GitHub API rate limit.',
          'Wait for rate limit reset or configure GITHUB_TOKEN in backend/.env, then Rescan Repository.'
        ),
      };
    }

    if (!treeRes.ok || !Array.isArray(treeBody.tree)) {
      return {
        owner,
        repo,
        canonicalUrl,
        defaultBranch,
        commitSha: null,
        scannedAt,
        scanStatus: 'Unavailable',
        scanError: `Failed to retrieve file tree from GitHub (HTTP ${treeRes.status}).`,
        automatedChecks: buildUnavailableChecks(
          'Unavailable',
          `Unable to retrieve repository tree (HTTP ${treeRes.status}).`,
          'File inspection failed due to GitHub API tree error.',
          'Click Rescan Repository to retry.'
        ),
      };
    }

    const filePaths = treeBody.tree
      .filter((entry) => entry.type === 'blob' && typeof entry.path === 'string')
      .map((entry) => entry.path);

    const automatedChecks = evaluateRepositoryFiles({
      owner,
      repo,
      defaultBranch,
      filePaths,
    });

    return {
      owner,
      repo,
      canonicalUrl,
      defaultBranch,
      commitSha,
      scannedAt,
      scanStatus: 'Success',
      scanError: null,
      automatedChecks,
    };
  } catch (error) {
    const isTimeout = error?.name === 'AbortError';
    const message = isTimeout
      ? 'Request to GitHub API timed out.'
      : `Network error contacting GitHub API: ${error.message}`;

    return {
      owner,
      repo,
      canonicalUrl,
      defaultBranch: null,
      commitSha: null,
      scannedAt,
      scanStatus: 'Unavailable',
      scanError: message,
      automatedChecks: buildUnavailableChecks(
        'Unavailable',
        message,
        'File inspection skipped because GitHub could not be reached.',
        'Check your internet connection and click Rescan Repository.'
      ),
    };
  }
}

module.exports = {
  AUTOMATED_CHECK_DEFINITIONS,
  parseGitHubUrl,
  evaluateRepositoryFiles,
  scanGitHubRepository,
};
