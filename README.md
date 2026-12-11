# DeployGuard — Software Deployment Readiness Analyzer

DeployGuard is a MERN stack software deployment readiness analyzer that combines **automated GitHub repository inspection** (via the GitHub REST API) with **manual developer verification** to determine whether a release is ready for deployment approval.

---

## Problem Statement

Developers often deploy releases without verifying essential repository hygiene, build health, tests, backups, security reviews, and rollback plans. DeployGuard replaces ad-hoc manual guesswork with a hybrid readiness workflow: it automatically inspects the target public GitHub repository's default branch, generates a release-type and environment-specific manual verification checklist, calculates a weighted readiness score on the backend, surfaces critical blockers and recommendations, and enforces an immutable approval gate.

---

## Key Features

### 1. Release Creation & Repository Scanning
- Enter **Project Name**, **Public GitHub Repository URL**, **Release Version**, **Release Description**, **Release Type** (`Feature Release`, `Bug Fix`, `Database Migration`, `Security Patch`), and **Target Environment** (`Development`, `Staging`, `Production`).
- Clicking **Scan Repository** validates inputs, inspects the GitHub repository's default branch via the GitHub REST API, and generates the corresponding manual verification checklist.

### 2. Automated GitHub Repository Inspection (Read-Only)
Performs five real checks against the repository's default branch and records the scanned **commit SHA** and **scan timestamp**:
1. **Repository accessibility** *(Critical)* — Verifies the repository exists and is publicly accessible.
2. **README availability** *(Optional)* — Checks whether `README.md` (case-insensitive at root) exists.
3. **Gitignore availability** *(Optional)* — Checks whether `.gitignore` exists at root.
4. **Package configuration** *(Optional)* — Checks whether `package.json` exists in `root`, `client/`, or `server/`.
5. **Environment template** *(Optional)* — Checks whether `.env.example` exists in `root`, `client/`, or `server/`.

Each automated check displays `Passed`, `Failed`, or `Unavailable`, along with the exact **reason**, **recommendation**, and `Critical` / `Optional` classification. Automated results are read-only and updated via **Rescan Repository**. Invalid URLs, private/404 repositories, rate limits, and network failures are handled cleanly.

### 3. Manual Developer Verification
Generates manual checks tailored to the selected `releaseType` and `environment`:
- **Common checks**: `Unit tests passed` *(Critical)*, `Application build successful` *(Critical)*, `Security review completed` *(Critical)*, `Rollback plan prepared` *(Critical)*, `Documentation reviewed` *(Optional)*.
- **Release-type check** *(Critical)*:
  - `Feature Release`: Feature functionality verified
  - `Bug Fix`: Bug fix and regression testing verified
  - `Database Migration`: Database backup created and verified
  - `Security Patch`: Vulnerability remediation verified
- **Production check** *(Critical, when Environment = Production)*: Production environment configuration verified.

Each manual check displays its **purpose**, **verification instructions**, status (`Pending`, `Passed`, `Failed`), and an optional **verification notes** field (e.g., `"All 24 test cases passed."`).

### 4. Hybrid Readiness Scoring & Decision Rules
Evaluated on the backend in [`backend/services/readinessService.js`](backend/services/readinessService.js):

```text
Readiness Score = (Total weight of passed checks / Total weight of all checks) × 100
```

- **NO-GO** (`High` risk): Any critical check is `Failed`, `Pending`, or `Unavailable`, OR no successful repository scan exists.
- **REVIEW** (`Medium` risk): Successful repository scan exists and all critical checks are `Passed`, but Readiness Score `< 80%`.
- **GO** (`Low` risk): Successful repository scan exists, all critical checks are `Passed`, and Readiness Score `>= 80%`.

### 5. Release Approval, Commit-Change Reset & Immutability
- **Approve Release** is enabled only when the decision is `GO`, and the backend independently validates all eligibility rules before approving.
- If **Rescan Repository** detects a new commit SHA on the default branch before approval, all manual verification statuses automatically reset to `Pending` so stale checks cannot carry over to new code.
- Once approved, the release becomes permanently **read-only** (no edits, rescans, manual updates, or deletions). Approval is an internal governance decision and does not trigger automated deployment.

---

## Architecture & Folder Structure

```text
Frigga/
├── package.json
├── README.md
├── backend/
│   ├── .env.example
│   ├── app.js
│   ├── server.js
│   ├── config/
│   │   └── db.js                         # Mongoose connection + Windows SRV DNS fallback
│   ├── models/
│   │   └── Release.js                    # Release schema with embedded automatedChecks & manualChecks
│   ├── services/
│   │   ├── githubScannerService.js       # Real GitHub REST API inspection (5 checks)
│   │   ├── checklistTemplateService.js   # Dynamic manual checklist generator
│   │   └── readinessService.js           # Weighted score, decision, risk, blockers, approval rules
│   ├── controllers/
│   │   └── releaseController.js          # REST handlers + commit-change reset on rescan
│   ├── routes/
│   │   └── releaseRoutes.js
│   ├── middleware/
│   │   ├── validateRelease.js
│   │   └── errorHandler.js
│   ├── seed/
│   │   └── seedData.js
│   └── tests/
│       ├── githubScannerService.test.js
│       ├── readinessService.test.js
│       └── releaseApi.test.js
└── frontend/
    ├── vite.config.js                    # /api proxy -> http://localhost:5000
    ├── tailwind.config.js
    └── src/
        ├── App.jsx
        ├── api/releaseApi.js             # Axios API client
        ├── components/                   # Layout, StatCard, StatusBadge, Modals
        └── pages/                        # Dashboard, CreateRelease, ReleaseAssessment
```

### REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/releases/stats` | Dashboard metrics (`totalReleases`, `approvedReleases`, `blockedReleases`, `averageReadinessScore`) |
| `GET` | `/api/releases/templates/preview` | Preview automated + manual checklist plan |
| `GET` | `/api/releases` | List releases with `search`, `environment`, `releaseType`, `decision`, `approved` filters |
| `GET` | `/api/releases/:id` | Get release assessment details |
| `POST` | `/api/releases` | Validate inputs, scan GitHub repository, generate manual checklist, and save |
| `POST` | `/api/releases/:id/rescan` | Re-run GitHub scan; resets manual statuses to `Pending` if commit SHA changed |
| `PUT` | `/api/releases/:id` | Edit unapproved release metadata |
| `DELETE` | `/api/releases/:id` | Delete unapproved release |
| `PATCH` | `/api/releases/:id/manual/:itemId` | Update manual check status (`Passed`/`Failed`/`Pending`) and/or verification notes |
| `POST` | `/api/releases/:id/approve` | Independently validate `GO` rules and lock release as read-only |

---

## Technology Stack

- **Database**: MongoDB with Mongoose
- **Backend**: Node.js, Express.js, dotenv, cors
- **Frontend**: React 18, Vite, React Router, Tailwind CSS, Axios, Lucide React
- **Testing**: `node:test`, `node:assert/strict`, Supertest

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Create `backend/.env` from `backend/.env.example`:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/deployguard?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
GITHUB_TOKEN=
```

> **MongoDB Atlas Note:** Ensure your current IP address (or `0.0.0.0/0` for local development) is added under **Atlas → Network Access**. If `MONGODB_URI` is unreachable during local development, `backend/config/db.js` automatically logs a warning and falls back to an in-memory MongoDB instance unless `ALLOW_MEMORY_DB=false` is set. Setting `GITHUB_TOKEN` is optional and increases GitHub's REST API rate limit from 60 to 5,000 requests/hour.

### 3. Run the Application
Start backend and frontend in separate terminals:
```bash
# Terminal 1 - Backend API (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 - Frontend UI (http://localhost:5173)
cd frontend
npm run dev
```

---

## Verified Test Results

### Backend Automated Suite (`cd backend && npm test`)
**10 / 10 tests passing across 3 suites** (`0` failures, `0` skipped):
- **GitHub Repository Scanner Service** (`3/3` passed): URL parsing/rejection, 5 automated checks across `root`/`client`/`server` + case-insensitive root README matching, and handling of 200 success, 404 inaccessible repo, 403 rate limit, and network errors.
- **DeployGuard Templates & Hybrid Readiness Scoring** (`3/3` passed): Dynamic manual checklist generation across all 12 `(releaseType, environment)` combinations, reachability of `NO-GO`, `REVIEW`, and `GO`, `NO-GO` enforcement when scan fails or critical check is incomplete, and approval eligibility checks.
- **REST API, GitHub Scan & MongoDB Persistence** (`4/4` passed): `/api/health`, template preview, `400` validation errors, real live GitHub scan (`https://github.com/expressjs/express`), manual check updates + notes (`"All 24 test cases passed."`), commit-change reset on `/rescan`, `GO` approval + read-only enforcement (`409 Conflict`), inaccessible repo handling, search/filters, unapproved edit/delete, and dashboard stats.

### Frontend Build & Browser End-to-End Verification
- **Production build (`cd frontend && npm run build`)**: `vite build` succeeded cleanly in `4.50s` with `0` errors.
- **Browser verification (`http://localhost:5173`)**: Verified Dashboard KPIs, `/releases/new` live plan preview, real GitHub scan of `https://github.com/expressjs/express`, saving verification notes and marking manual checks `Passed` (`NO-GO` → `GO` at `94.12%`), approving & locking the release, reload persistence, search/input contrast, and `0` console or failed network errors.

---

## Known Limitations

- **Public GitHub repositories only**: Private repositories require authenticated token support beyond unauthenticated public scanning.
- **No user authentication / RBAC**: Any user with access to the interface can create, assess, or approve releases.
- **GitHub REST API rate limits**: Unauthenticated requests are capped at 60 requests/hour per IP (mitigable by setting `GITHUB_TOKEN` in `backend/.env`).
- **In-memory fallback behavior**: If MongoDB Atlas rejects connections (e.g., IP not whitelisted), data persists only for the lifetime of that server process until Atlas Network Access is configured.

---

## Code0-Assisted Development Log (Template)

Document 3–5 genuine Code0-assisted development activities below:

### Activity 1: `[Title]`
- **Context**: `[What you were building or debugging]`
- **Code0 Suggestion**: `[What Code0 suggested]`
- **Independent Verification**: `[How you tested or verified it yourself]`
- **Outcome**: `[Final decision and result]`

### Activity 2: `[Title]`
- **Context**: `[What you were building or debugging]`
- **Code0 Suggestion**: `[What Code0 suggested]`
- **Independent Verification**: `[How you tested or verified it yourself]`
- **Outcome**: `[Final decision and result]`

### Activity 3: `[Title]`
- **Context**: `[What you were building or debugging]`
- **Code0 Suggestion**: `[What Code0 suggested]`
- **Independent Verification**: `[How you tested or verified it yourself]`
- **Outcome**: `[Final decision and result]`
#   D e p l o y G u a r d  
 