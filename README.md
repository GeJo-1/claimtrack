# ClaimTrack

**A web-based insurance claims management and tracking system.**
A demonstration prototype built for the UPSA final-year project (Group 49, case company: Priority Insurance).

> **Prototype notice.** ClaimTrack uses **synthetic (invented) data only**. No payments are made, no decision is
> taken automatically, and no real emails or text messages are sent. Please never enter real personal details.

ClaimTrack lets a customer submit an insurance claim in a few guided steps and follow it from the first answer to
the final decision. Claims officers and supervisors work the claims, and an administrator looks after accounts and
settings. Everything that happens to a claim is written to a permanent audit trail.

## The four goals

| #   | Goal                                   | How the system delivers it                                                                                                                                                                      |
| --- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Traceability**                       | Every claim gets a reference number (for example `CLM-2026-000050`), a live status tracker, a plain-English "what happens next" panel and a timeline of everything that happened.               |
| 2   | **Accessibility**                      | Mobile-first screens, keyboard and screen-reader support, large tap targets, light and dark themes, checked automatically with axe on every important page.                                     |
| 3   | **Operational visibility**             | Supervisors see dashboards, a deadline (SLA) monitor, bottleneck timings and flags, workload per officer and CSV reports. Every number comes from real database records.                        |
| 4   | **Accountability and data protection** | Role-based access checked on the server for every request, an append-only audit log, private document storage, and a privacy notice that refers to Ghana's Data Protection Act, 2012 (Act 843). |

## Who can do what

| Role               | Signs in at    | Home page | In short                                                                                                                                            |
| ------------------ | -------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Customer**       | `/login`       | `/claims` | Starts, saves, submits and tracks their own claims; uploads documents; replies to requests for information.                                         |
| **Claims officer** | `/staff-login` | `/staff`  | Works the queue: takes claims, asks for information, adds internal notes, moves claims along, recommends a decision.                                |
| **Supervisor**     | `/staff-login` | `/staff`  | Everything an officer does, plus assigns claims, confirms or overrides decisions, and sees the management pages and the audit log.                  |
| **Administrator**  | `/admin-login` | `/admin`  | Manages accounts, claim types and document checklists, deadline rules and holidays. Can read the audit log. **Never sees the contents of a claim.** |

The three sign-in pages are separate on purpose. The server also checks which page was used, so a customer cannot
sign in through the administrator page.

### Permission matrix

The matrix lives in one file, [`shared/src/permissions.ts`](shared/src/permissions.ts). The server enforces it on
every protected route, the website uses it to show or hide buttons, and the tests prove it.

| Permission                                 | Customer | Claims officer | Supervisor | Administrator |
| ------------------------------------------ | :------: | :------------: | :--------: | :-----------: |
| `claim:create` (start a claim)             |   yes    |                |            |               |
| `claim:view:own`                           |   yes    |                |            |               |
| `claim:edit:own-draft`                     |   yes    |                |            |               |
| `document:upload:own`                      |   yes    |                |            |               |
| `info:respond` (answer a request)          |   yes    |                |            |               |
| `claim:view:any`                           |          |      yes       |    yes     |               |
| `claim:take` (pick up an unassigned claim) |          |      yes       |    yes     |               |
| `claim:advance` (change status)            |          |      yes       |    yes     |               |
| `note:add` (internal notes)                |          |      yes       |    yes     |               |
| `info:request` (ask the customer)          |          |      yes       |    yes     |               |
| `decision:recommend`                       |          |      yes       |    yes     |               |
| `settlement:record`                        |          |      yes       |    yes     |               |
| `claim:assign`                             |          |                |    yes     |               |
| `decision:resolve` (final decision)        |          |                |    yes     |               |
| `dashboard:view`                           |          |                |    yes     |      yes      |
| `audit:view`                               |          |                |    yes     |      yes      |
| `user:manage`                              |          |                |            |      yes      |
| `settings:manage`                          |          |                |            |      yes      |

Rules the tests lock in: only a supervisor can make the final decision or assign claims; an officer can never
finalise a decision alone; an administrator has no power over claim contents; staff cannot act as customers; a
customer can only reach their own claims, and anything else answers "not found".

## Quick start

### What you need

- **Node.js 20 or newer** (the project was built with Node 22)
- **PostgreSQL 17** running on your computer (any recent version should work)
- **Git**

### Set it up (about five minutes)

```powershell
# 1. Get the code and install everything
git clone <your repository address> claimtrack
cd claimtrack
npm install

# 2. Create your settings file, then open .env and fill in the values (see the table below)
Copy-Item .env.example .env

# 3. Create the database, apply every migration and load the demo data
npm run db:reset

# 4. Start the API (port 4000) and the website (port 5173) together
npm run dev
```

Open **http://localhost:5173**.

On macOS or Linux, use `cp .env.example .env` for step 2.

### The settings file (`.env`)

| Setting          | What it is                                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`   | Your PostgreSQL address. Replace `YOUR_PASSWORD` with your own PostgreSQL password.                                                                             |
| `SESSION_SECRET` | A long random text (at least 32 characters) used to protect sessions. Make one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `PORT`           | The API port. Default `4000`.                                                                                                                                   |
| `CLIENT_ORIGIN`  | Where the website runs. Default `http://localhost:5173`.                                                                                                        |
| `NODE_ENV`       | `development` or `production`.                                                                                                                                  |
| `UPLOAD_DIR`     | Private folder for uploaded documents. Default `./server/storage/uploads` (outside any public folder, and ignored by Git).                                      |
| `DEMO_MODE`      | `true` or `false`. See "Demo accounts" below.                                                                                                                   |

> **Never commit `.env`.** It is already listed in `.gitignore`. Only `.env.example`, which holds no secrets, is
> committed.

## Demo accounts

All demo accounts share one **synthetic** password: **`ClaimTrack#2026`**. It exists only in the demo data.

| Role           | Name             | Email                             | Sign in at     |
| -------------- | ---------------- | --------------------------------- | -------------- |
| Customer       | Kojo Appiah      | `kojo.appiah@claimtrack.demo`     | `/login`       |
| Customer       | Ama Mensah       | `ama.mensah@claimtrack.demo`      | `/login`       |
| Claims officer | Kofi Asante      | `kofi.asante@claimtrack.demo`     | `/staff-login` |
| Claims officer | Akosua Frimpong  | `akosua.frimpong@claimtrack.demo` | `/staff-login` |
| Supervisor     | Kwame Boateng    | `kwame.boateng@claimtrack.demo`   | `/staff-login` |
| Supervisor     | Abena Serwaa     | `abena.serwaa@claimtrack.demo`    | `/staff-login` |
| Administrator  | Efua Owusu-Ansah | `efua.owusu@claimtrack.demo`      | `/admin-login` |

The data set also holds two more claims officers (Yaw Darko, Adwoa Nyarko) and six more customers (Esi Quartey,
Nana Yaw Osei, Selina Adjei, Emmanuel Tetteh, Gifty Ofori, Mohammed Abdul-Rahman), with claims spread across every
status so every screen has something to show. In total: 1 administrator, 2 supervisors, 4 officers, 8 customers.

**Demo shortcuts.** In development (and in a build made with `VITE_DEMO_MODE=true`) each sign-in page shows small
buttons for its own kind of account. They **fill in the email only**. You type the password yourself, so the
password is never placed in the page. The `DEMO_MODE` setting in `.env` is read by the server; the sign-in
shortcuts are controlled by the website build (development mode or `VITE_DEMO_MODE`).

**Starting fresh.** `npm run db:reset` wipes the database and loads the demo data again. Do this before a
presentation so the dates and statuses look right.

## Everyday commands

Run these from the project folder.

| Command                                   | What it does                                                                                                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                             | Starts the API and the website together (with automatic reload).                                                                                                                 |
| `npm run format` / `npm run format:check` | Tidies all code with Prettier / only checks it.                                                                                                                                  |
| `npm run lint`                            | Looks for likely mistakes with ESLint.                                                                                                                                           |
| `npm run typecheck`                       | Checks every TypeScript file (client, server, shared, prisma, e2e).                                                                                                              |
| `npm test`                                | Runs the automated tests of all three packages.                                                                                                                                  |
| `npm test --workspace shared`             | Shared rules (permission matrix, status moves, schemas). Quick.                                                                                                                  |
| `npm test --workspace server`             | API tests against a real PostgreSQL database named `claimtrack_test`, which is created and reset automatically.                                                                  |
| `npm test --workspace client`             | Screen tests with Testing Library and axe (about nine minutes).                                                                                                                  |
| `npm run perf`                            | Builds the website and checks the download-size budget.                                                                                                                          |
| `npm run e2e`                             | Real-browser checks with Playwright (accessibility, responsive layouts; about 22 minutes). The app must be running. Add `-- accessibility` to run only the accessibility checks. |
| `npm run e2e:screenshots`                 | Takes the documentation screenshots into `docs/screenshots/`.                                                                                                                    |
| `npm run db:reset`                        | Wipes the database, applies all migrations and loads the demo data.                                                                                                              |
| `npm run db:migrate`                      | Applies new migrations during development.                                                                                                                                       |
| `npm run db:seed`                         | Loads the demo data.                                                                                                                                                             |
| `npm run db:studio`                       | Opens Prisma Studio, a window onto the database.                                                                                                                                 |
| `npm run db:generate`                     | Re-creates the typed database code after a schema change.                                                                                                                        |

## Technology

| Part         | Choice                                                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website      | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Motion (animation), Phosphor icons. Fonts: Fraunces (headlines) and Geologica (everything else), both self-hosted |
| 3D           | One React Three Fiber hero object on the landing page only, loaded on demand, with a still fallback on phones, low-power devices and for reduced motion                      |
| Charts       | Drawn by hand in SVG (no chart library)                                                                                                                                      |
| API          | Express 5 and TypeScript                                                                                                                                                     |
| Shared rules | A `shared` package (Zod schemas, roles, permissions, status moves, deadline rules) used by **both** the website and the API, so they can never disagree                      |
| Database     | PostgreSQL with Prisma                                                                                                                                                       |
| Security     | Argon2id password hashing, cookie sessions stored in the database, CSRF tokens, Helmet headers, rate limiting, Multer uploads with a file-signature check                    |
| Tests        | Vitest, Testing Library, Supertest, axe-core and Playwright                                                                                                                  |

## Tests

At the last complete run (28 December 2026) everything passed:

| Suite                                                       | Tests |
| ----------------------------------------------------------- | ----: |
| Shared rules                                                |   136 |
| Server API (real PostgreSQL)                                |   394 |
| Client screens                                              |   299 |
| Real-browser checks (accessibility, layouts at four widths) |    31 |

The performance budget, `npm run typecheck` and `npm run lint` also pass. [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md)
explains what each suite proves.

## Project layout

```
claimtrack/
├─ client/        The website (React). pages/, components/, layouts/, claims/, staff/, manage/, lib/ ...
├─ server/        The API (Express). routes/, middleware/, and one folder per area of work
│                 (claims, staff, users, settings, documents, sla, audit ...), plus tests/
├─ shared/        Rules used by both sides: roles, permissions, claim statuses, Zod schemas
├─ prisma/        schema.prisma, migrations/, and the synthetic seed data (seed/)
├─ e2e/           Playwright browser checks and the screenshot script
├─ scripts/       checkBudget.mjs (the download-size budget)
└─ docs/          The documentation set
```

Every source file starts with a header comment that says what the file is for, who uses it, how it works in plain
English and which requirement it serves, so you can open any file and understand it without the rest of the project.

## Documentation

| Document                                       | What it is for                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | How the system is built: components, request flow, data model, security, deadline clock, known limitations.                                |
| [`docs/CODE_TOUR.md`](docs/CODE_TOUR.md)       | "If you want to change X, open file Y", recipes for common changes, and the path of one request through the code.                          |
| [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md)       | What is tested, how to run it, the proposal's seven test areas mapped to real tests, and what is not covered.                              |
| `docs/TRACEABILITY.md`                         | Each research objective and requirement mapped to the feature and the test that proves it, with an honest list of what is not implemented. |
| `docs/USER_GUIDE.md`                           | Step-by-step guide for each role, with screenshots, and a five-minute demo script.                                                         |

## Honest limits

ClaimTrack is a prototype. It makes no automatic decisions, handles no payments, uses no AI or chatbot, and shows no
invented savings figures. Every page footer carries a "Prototype – synthetic data" notice.

A full list of known limitations (for example: no email verification or self-service password reset, rate limits held
in memory, documents stored on local disk, no virus scanning) is in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#13-known-limitations-and-honest-notes). The privacy notice has not
been reviewed by a lawyer.
