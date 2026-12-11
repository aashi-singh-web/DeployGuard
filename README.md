# DeployGuard — Software Deployment Readiness Analyzer

DeployGuard is a MERN stack application that combines automated GitHub repository scanning with manual developer verification to assess deployment readiness, identify critical blockers and provide actionable recommendations.

## Features

- Automated GitHub repository inspection.
- Dynamic manual verification checklist.
- Weighted readiness score and risk assessment.
- GO, REVIEW and NO-GO decisions.
- Repository rescanning and release approval.
- Dashboard with release statistics.

## Tech Stack

- **Frontend:** React.js, Vite, Tailwind CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB
- **API Integration:** GitHub REST API, Axios

## Installation and Setup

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