# ClaimTrack

A web-based Insurance Claims Management and Tracking System: a working prototype for a final-year
interdisciplinary project (Information Technology + Business Administration), Ghana.

> **Prototype – synthetic data only.** No real money moves, no claim is ever approved or rejected
> automatically, and nothing connects to a real insurer's systems.

## Quick start (Windows, macOS, Linux)

Requirements: Node.js 20+, Git, PostgreSQL 15+.

    git clone <repository-url>
    cd claimtrack
    npm install
    cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
    # edit .env: set DATABASE_URL and SESSION_SECRET
    npm run dev

The website runs on http://localhost:5173 and the API on http://localhost:4000.

Database setup, seed data, demo accounts, the permission matrix and the full feature list are added
in later stages.

## Scripts

| Command             | What it does                            |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Starts the API and the website          |
| `npm run lint`      | Checks the code for problems            |
| `npm run format`    | Tidies the code formatting              |
| `npm run typecheck` | Checks all TypeScript types             |
| `npm test`          | Runs the automated tests (from Stage 3) |
