# DeployGuard — Software Deployment Readiness Analyzer

DeployGuard is a MERN stack application that combines automated GitHub repository scanning with manual developer verification to assess deployment readiness, identify critical blockers and provide actionable recommendations.

## Live Link: https://deployguard-8a56.onrender.com/

## Features

- Automated GitHub repository inspection.
- Dynamic manual verification checklist.
- Weighted readiness score and risk assessment.
- GO, REVIEW and NO-GO decisions.
- Repository rescanning and release approval.
- Dashboard with release statistics.

## Verification Workflow & Disclaimer

- Automated Checks: Automatically evaluated by scanning the repository using the GitHub REST API.

- Manual Checks: Developers must independently verify each requirement before marking it as Passed or Failed.

- Readiness Score: Calculated by combining automated and manual check results to determine the GO, REVIEW or NO-GO decision.

- API Limitation: Repeated scans may exhaust GitHub's API rate limit. Manual checks remain editable for unapproved releases, but approval requires a successful repository scan. If it says Github API limit exceeded TRY AGAIN after 10mins. Still you can pass manual checks.

DeployGuard assesses deployment readiness; it does not execute tests or perform actual deployments.

## DEMO VIDEO https://drive.google.com/file/d/1Plnbd6nPXsPrdc3KMD7cAGyiiYiAysSi/view?usp=sharing

## Tech Stack

- **Frontend:** React.js, Vite, Tailwind CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB
- **API Integration:** GitHub REST API, Axios

## Installation and Setup
Website Deployed kindly visit the live link

else

Ensure Node.js and npm are installed. Configure the required environment variables before starting the application.

### 1. Start Backend

Open a terminal in the project root:

```bash
cd backend
npm install
npm run dev
```

### 2. Start Frontend

Open another terminal in the project root:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed in the frontend terminal.

**Note:** Keep both terminals running while using the application.

## How It Works

1. Enter a public GitHub repository URL and release details.
2. Automatically scan the repository for essential files.
3. Complete the manual verification checklist.
4. Review the readiness score, critical blockers and recommendations.
5. Approve the release once all critical checks pass and readiness reaches at least 80%.

## Code0-Assisted Development

Code0 was used as an AI-assisted development tool to analyze, review and validate DeployGuard, with a focus on code quality, reliability, business logic and functional testing.

### 1. GitHub API Integration and Error Handling

- **Assistance:** Reviewed the repository scanning service and identified potential edge cases involving URL validation, truncated GitHub file trees, API rate limits, request timeouts and stale manual verification statuses.


### 2. Readiness Score and Decision Logic

- **Assistance:** Analyzed weighted scoring, critical blocker detection, the 80% readiness threshold and release approval conditions.

### 3. Code Optimization and Maintainability

- **Assistance:** Identified redundant dashboard statistics API calls during search and filtering, duplicate conditional branches in the rescan notification handler and a potentially unused backend dependency.

### 4. Manual Verification Workflow

- **Assistance:** Traced the manual checklist workflow from React status updates to Express API validation, MongoDB persistence and readiness recalculation.

### 5. Automated Testing and Validation

- **Assistance:** Recommended additional test scenarios for repository scanning, manual verification, readiness calculation, approval eligibility and database persistence. Executed the existing backend test suite using an in-memory database.

## Test Results

| Metric | Result |
|---|---|
| Total backend tests | 10 |
| Passed | 10 |
| Failed | 0 |
| Success rate | 100% |
| Test database | In-memory MongoDB |

Run the backend tests from the project root using PowerShell:

```powershell
$env:USE_MEMORY_DB='true'
npm run test:backend
```

## AI-Assisted Development Experience

Code0 helped identify potential edge cases, understand existing code flows, evaluate business logic and validate backend functionality. It was particularly useful for identifying issues that may not be apparent during regular functional testing.
