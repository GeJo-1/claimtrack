# ClaimTrack test plan

This document says **what is tested, how, and what is not**. It is written so that a lecturer can check each claim
about the system against a named test, and so that a developer can run everything with a few commands.

Test data is always synthetic. The tests never touch the demonstration database: the API tests use a separate
database called `claimtrack_test`, which is rebuilt from the migrations and seeded before the run.

## Contents

1. [The layers of testing](#1-the-layers-of-testing)
2. [The numbers](#2-the-numbers)
3. [How to run everything](#3-how-to-run-everything)
4. [The test areas of the proposal (Table 2)](#4-the-test-areas-of-the-proposal-table-2)
5. [Other quality checks](#5-other-quality-checks)
6. [A short manual check before a demonstration](#6-a-short-manual-check-before-a-demonstration)
7. [What is not covered](#7-what-is-not-covered)

---

## 1. The layers of testing

| Layer             | Tool                                | What it proves                                                                                                                                                                                                                 | Where                                       |
| ----------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| **Shared rules**  | Vitest                              | The rules both sides depend on: the permission matrix, status moves, who may do what to a claim, and every input rule (Zod schemas). Fast, no database.                                                                        | `shared/src/**/*.test.ts`                   |
| **API**           | Vitest + Supertest, real PostgreSQL | Each address does what it should, refuses what it should, and records what it should. Real database, real sessions, real cookies.                                                                                              | `server/src/tests/`                         |
| **Screens**       | Vitest + Testing Library + axe      | Each component and page shows the right thing, validates before calling the server, shows the server's refusals, and has no accessibility violations that can be detected without a real browser.                              | `client/src/**/*.test.tsx`                  |
| **Real browser**  | Playwright + axe                    | Every screen, for every role, in light and dark theme, passes the accessibility checker including colour contrast; every screen fits at 320, 375, 768 and 1024 pixels wide, with tap targets big enough and no console errors. | `e2e/`                                      |
| **Download size** | `scripts/checkBudget.mjs`           | The first download and every page stay within agreed sizes; the 3D hero is not in the first download.                                                                                                                          | `npm run perf`                              |
| **Static checks** | TypeScript, ESLint, Prettier        | The code compiles under strict settings, has no unused variables or hook mistakes, and is consistently formatted.                                                                                                              | `npm run typecheck`, `lint`, `format:check` |

The API tests are the backbone: they check the rules at the one place nobody can bypass, the server. The screen
tests check that the website explains those rules kindly.

## 2. The numbers

From the last complete run (28 December 2026):

| Suite                                          | Test files |                                                  Tests | Result            | Time              |
| ---------------------------------------------- | ---------: | -----------------------------------------------------: | ----------------- | ----------------- |
| Shared (`npm test --workspace shared`)         |         15 |                                                    136 | all passed        | about 5 seconds   |
| Server API (`npm test --workspace server`)     |         35 |                                                    394 | all passed        | about 2.5 minutes |
| Client screens (`npm test --workspace client`) |         47 |                                                    299 | all passed        | about 9 minutes   |
| Real browser (`npm run e2e`)                   |          3 |                     31 (30 checks and 1 sign-in setup) | all passed        | about 22 minutes  |
| Performance budget (`npm run perf`)            |        n/a | 6 headline checks and a size check for every lazy page | all within budget | under a minute    |

That is **829 automated tests** in the three Vitest suites, plus the browser and budget checks. `npm run typecheck` and
`npm run lint` also finished with no problems.

## 3. How to run everything

From the project folder, in PowerShell:

```powershell
npm run format:check        # is the code tidy?
npm run typecheck           # does everything compile?
npm run lint                # any likely mistakes?
npm test --workspace shared
npm test --workspace server # needs PostgreSQL running; rebuilds claimtrack_test by itself
npm test --workspace client # several minutes
npm run perf                # builds the website and checks the download size
npm run e2e                 # needs the app running (npm run dev in another window)
```

Notes:

- `npm test` at the top runs all three Vitest suites one after another.
- The server tests run their files in parallel against one test database. A test must therefore leave nothing
  visible behind. Tests that exercise a real change run it inside a database transaction that is rolled back at the
  end, or clean up what they created.
- Each server test file builds its own copy of the app, so rate limits and other in-memory state do not leak
  between files.
- Run `npm run db:reset` before a demonstration or before taking screenshots. The browser checks open notification
  pages, which marks demo notifications as read.
- To run only the accessibility part of the browser checks: `npm run e2e -- accessibility`.

## 4. The test areas of the proposal (Table 2)

The project proposal lists seven areas that testing had to cover. For each one this section names the tests that
cover it. Test names are quoted so they can be found with a search. A finer mapping from every research objective to
features and tests is in `TRACEABILITY.md`.

### 4.1 Claim submission and validation

_Is every answer checked, and can an incomplete or invalid claim never be submitted?_

| What is checked                   | Where                                                                                       | Examples                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Each answer's rule                | `shared/src/schemas/claimWizard.test.ts` (19 tests)                                         | accepts today and yesterday but **rejects the future**; accepts exactly **365 days ago and rejects 366**; plates are written in one standard form; a **policy number that is too short** is rejected; a **short description, a zero loss and fractions of a pesewa** are rejected; a vehicle is required **only for motor claims**; submitting **needs both tick-boxes**       |
| The whole journey through the API | `server/src/tests/claimWizard.test.ts` (16 tests)                                           | a draft starts with **no reference number**, a timeline entry and an audit entry; **"what happened" cannot be saved before "when and where"**; a future incident date is refused **naming that field**; a motor claim **requires a vehicle registration**; submitting **needs both tick-boxes** and **lists what is missing**; a second submission and later edits are refused |
| The wizard on screen              | `client/src/claims/StepIncident.test.tsx`, `StepReview.test.tsx`, `WizardProgress.test.tsx` | blank steps send nothing; a valid step is saved before moving on; review **does not submit until both boxes are ticked**; people cannot jump ahead to a step they have not reached                                                                                                                                                                                             |
| Registration                      | `server/src/tests/register.test.ts` (7 tests), `shared/src/schemas/auth.test.ts`            | weak passwords, missing consent and mismatched passwords are refused with a message per field; a **sneaked-in admin role is ignored**                                                                                                                                                                                                                                          |

### 4.2 Document upload: allowed and blocked types and sizes

_Can only real PDF, JPG and PNG files of acceptable size be uploaded, and only by the right person?_

| What is checked             | Where                                           | Examples                                                                                                                                                                                                                                   |
| --------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Looking inside the file     | `server/src/tests/documents.test.ts` (19 tests) | real PDF, JPEG and PNG recognised **by their first bytes**; programs, plain text and empty files rejected; **a program renamed to .jpg** and **text renamed to .pdf** are refused and **nothing is stored**; a PDF renamed .png is refused |
| Size and count              | same file                                       | **a file over 5 MB is refused**; the claim **stops at 15 documents** (`MAX_DOCUMENTS_PER_CLAIM`); **5 unfinished drafts** at most (`drafts.test.ts`, `MAX_OPEN_DRAFTS`)                                                                    |
| Where files go              | same file                                       | a real PDF is stored **privately** with a fingerprint, a timeline entry and an audit entry; storage names and checksums are **never exposed** in lists                                                                                     |
| Who may upload and download | same file, `drafts.test.ts`                     | needs a signed-in customer; **someone else's claim is refused and audited**; uploads **lock once the claim is submitted**, after which an officer can download                                                                             |
| The checklist               | same file                                       | a file links only to a checklist item **of the right claim type**                                                                                                                                                                          |
| The screen                  | `client/src/claims/DocumentUploader.test.tsx`   | a file of the wrong type is refused on the device **without sending anything**                                                                                                                                                             |

### 4.3 Reference number generation

_Are claim references unique, in order and in the right format?_

| What is checked      | Where                                    | Examples                                                                                                                                                  |
| -------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The format           | `shared/src/schemas/claimWizard.test.ts` | **builds references with a padded running number**; **refuses nonsense numbers**; **recognises the format** (`CLM-2026-000123`)                           |
| Order and uniqueness | `server/src/tests/claimWizard.test.ts`   | **takes the reference number from the year counter, in order**; drafts have none until submitted. The reference is also `@unique` in the database schema. |

### 4.4 Status changes and invalid transitions

_Can a claim only move along allowed paths, by the right people?_

| What is checked                      | Where                                                                         | Examples                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The state machine                    | `shared/src/statusTransitions.test.ts` (10 tests)                             | an officer can start a review; **rejects jumping from SUBMITTED straight to SETTLEMENT_RECORDED**; **an officer cannot approve or decline alone**; **APPROVED is reachable only from DECISION_PENDING**; **administrators have no claim transitions at all**; **DECLINED and CLOSED are final**; every status has an entry in the table |
| Who may do what to a claim right now | `shared/src/staffActions.test.ts` (12 tests)                                  | only the handling officer can move a claim; decision statuses are **never offered to the plain status control**; **nothing is offered while a decision is waiting**; an approved claim walks through settlement to closed; an officer is kept away from a claim someone else handles                                                    |
| Through the API                      | `server/src/tests/staffWork.test.ts`, `staffDecisions.test.ts`                | **refuses moves the state machine does not allow, changing nothing**; an officer who has not taken the claim is refused and the **refusal is recorded**; a supervisor may work any claim; closing stamps the dates                                                                                                                      |
| The decision workflow                | `server/src/tests/staffDecisions.test.ts` (9 tests), `staffApprovals.test.ts` | recommending **needs a reason**; the final answer is **refused for officers, customers and administrators, changing nothing**; a supervisor's approval **stamps the liability date**; declining needs a plain-words reason for the customer, who **never sees the internal one**; sending back returns to assessment                    |
| The customer-side status view        | `client/src/claims/statusJourney.test.ts` (7 tests)                           | the tracker is truthful for every kind of claim: paused while information is owed, approved but unsettled, declined with no settlement stage, closed                                                                                                                                                                                    |

### 4.5 The permission matrix: allowed, refused (403), and ownership

_Does every role get exactly the access it should, on the server?_

| What is checked                | Where                                                                                                                                 | Examples                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The matrix itself              | `shared/src/permissions.test.ts` (8), `permissionInvariants.test.ts` (8)                                                              | **only a supervisor can make the final decision or assign claims**; **administrators have no power over claim contents**; staff cannot act as customers; a supervisor can do everything an officer can; only the administrator manages users and settings; no permission is held by nobody                                                                                                                                          |
| Every real address, every role | `server/src/tests/permissionMatrix.test.ts` (45 tests)                                                                                | for each role and each address the answer matches the matrix (**36 role-and-address cases**); **every address answers 401 to a stranger**                                                                                                                                                                                                                                                                                           |
| No route without a guard       | `server/src/tests/routeGuards.test.ts` (8 tests)                                                                                      | the route files are read, and the test **fails if any route lacks `requirePermission` or `requireUser`**; the only public exceptions are the sign-in routes and the claim-type list; `app.ts` keeps its protective order (headers, rate limits, JSON, session, CSRF, routers, not-found, error handler)                                                                                                                             |
| Ownership                      | `server/src/tests/permissions.test.ts` (10 tests)                                                                                     | a customer sees **exactly their own claims**; opening someone else's gives **404, not 403, and the attempt is audited**; staff see all submitted claims **and no drafts**; **an administrator is refused (403) and audited**                                                                                                                                                                                                        |
| Refusals everywhere else       | each area's test file                                                                                                                 | users, settings, claim types, audit, dashboard, insights, notifications, profile and documents each have a "who may use this" test (for example `users.test.ts`: "refuses a stranger", one test per non-administrator role)                                                                                                                                                                                                         |
| The sign-in doors              | `server/src/tests/portals.test.ts` (8)                                                                                                | each role is **refused on the wrong sign-in page, even with the correct password**, and the refusal is audited                                                                                                                                                                                                                                                                                                                      |
| Security behaviour             | `server/src/tests/securityBaseline.test.ts` (17), `csrf.test.ts` (7), `sessions.test.ts` (7), `auth.test.ts` (6), `rateLimit.test.ts` | Helmet headers; `no-store` on every API reply; session cookie not readable by scripts; **forged requests refused** (no token, wrong token, someone else's token, another website's origin); **a stack trace is never shown**; a body over 1 MB is refused; **lockout after 5 wrong passwords**; **the 11th failed sign-in gets 429**; sessions expire when idle or past the absolute limit; **only a hash of the ticket is stored** |

### 4.6 Dashboard totals

_Do the management figures match the records?_

| What is checked | Where                                                                                                                           | Examples                                                                                                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The arithmetic  | `server/src/tests/dashboard.test.ts` (17 tests)                                                                                 | headline figures, **every status counted in journey order with zeros included**, types biggest first, claims per day for 30 days, ageing groups, open claims per person plus the unassigned pool, deadlines by colour; copes with **no claims at all**; a holder missing from the staff list is kept **so totals still add up** |
| The API         | same file                                                                                                                       | **only supervisors and administrators** may read it; **figures add up to each other** (one snapshot of the records); **no customer contact details or password data**                                                                                                                                                           |
| Insights        | `server/src/tests/insights.test.ts` (14)                                                                                        | bottleneck averages use finished stays only; the slowest stage is named only when enough stays back it up; one flag per rule; **never flags claims that are finished**; **no personal details**                                                                                                                                 |
| The screens     | `client/src/pages/ManagementDashboardPage.test.tsx`, `ReportsPage.test.tsx`, `InsightsPage.test.tsx`, `SlaMonitorPage.test.tsx` | figures are shown with honest labels and each chart label sits beside its number; a supervisor gets links into claims, an administrator does not                                                                                                                                                                                |
| The exports     | `server/src/tests/csv.test.ts`, `auditScreen.test.ts`                                                                           | CSV quoting is correct, **spreadsheet formulas are neutralised**, **no customer contact details** in the claims register                                                                                                                                                                                                        |
| Deadlines       | `server/src/tests/sla.test.ts` (13)                                                                                             | the discharge voucher deadline of **3 working days after liability is admitted** skips weekends and public holidays; the payment deadline of **5 working days after the voucher is signed**; amber, red and overdue; no clock before liability or after payment; **cannot loop forever** if no working days are configured      |

These tests check the counting logic with built-for-the-purpose claims and check that the API's figures agree with
each other. There is no test that fixes the exact number of claims in the demo data.

### 4.7 Audit entries

_Is every important action recorded, and can the record be trusted?_

| What is checked     | Where                                                              | Examples                                                                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Entries are written | the test file of each area                                         | creating a draft, submitting, uploading, deleting, status changes, assigning, notes, requests, decisions, user changes, setting changes, profile and password changes, sign-ins (success, failure, logout) and refused attempts all assert their audit entry |
| No noise            | `profile.test.ts`, `claimTypeSettings.test.ts`, `settings.test.ts` | **no entry when nothing actually changed**; entries record **before and after** values where relevant                                                                                                                                                        |
| Nothing sensitive   | `audit.test.ts`                                                    | the log **never contains passwords, hashes or tokens**; password and temporary-password changes are recorded **without** the password                                                                                                                        |
| Tamper resistance   | `server/src/tests/audit.test.ts`                                   | the log **cannot be edited or deleted, even by the application itself** (a database trigger)                                                                                                                                                                 |
| Reading it          | `audit.test.ts` (9), `auditScreen.test.ts` (8)                     | only supervisors and administrators; filters (action, person name ignoring capitals, claim reference part, dates); paging without overlap; CSV export with the agreed columns and **no raw before/after values**                                             |
| The screen          | `client/src/pages/AuditLogPage.test.tsx` (8)                       | plain-English actions; filters apply only on "Apply filters"; the CSV link follows the filters; a supervisor can open the claim, an administrator cannot                                                                                                     |

An important honest note: the design guarantee that **a failed change leaves no audit entry** comes from how the code
is written (the audit entry is written inside the same database transaction as the change). No test deliberately
forces a failure half-way through a change to prove that. This is listed in section 7.

## 5. Other quality checks

**Accessibility.**

- In the screen tests, `client/src/a11y/accessibility.test.tsx` (12 tests) runs the axe checker over the building
  blocks (buttons, fields, the calendar, loading and error states, every status pill) and the public pages.
  It first proves the checker really finds problems.
- In a real browser, `e2e/accessibility.spec.ts` runs axe on every screen for each role in light and dark theme
  (10 tests). Only the browser can check colour contrast.

**Responsive layout.** `e2e/responsive.spec.ts` (20 tests) opens every screen for every role at 320, 375, 768 and
1024 pixels and checks that nothing sticks out sideways, tap targets are big enough and the console has no errors.

**Performance budget.** `npm run perf` (compressed sizes): first download at most 210 kB of JavaScript and 25 kB of
stylesheets; any page or shared piece at most 70 kB; the 3D hero at most 260 kB, fetched on demand and absent from the
first download.

**Strict compilation.** TypeScript runs with the strictest useful settings (no implicit overrides, exact optional
properties, checked indexes, `import type`), over the website, API, shared package, database seed and browser tests.

**Seed data.** `seedDocuments.test.ts` proves the demo claims come with real, valid documents; `enumSync.test.ts`
proves the fixed lists in the shared package and the real database never drift apart.

## 6. A short manual check before a demonstration

About ten minutes, after `npm run db:reset` and `npm run dev`:

1. **Customer** (`kojo.appiah@claimtrack.demo`): sign in at `/login`; open a claim and read its tracker and timeline;
   start a new claim, answer the steps, try a future date (refused), upload a PDF, submit; note the reference number.
2. **Claims officer** (`kofi.asante@claimtrack.demo`, at `/staff-login`): open the queue; take the new claim; move it
   into review; ask the customer for information; add an internal note.
3. **Customer** again: see the request for information on the claim page and reply.
4. **Claims officer** again: move the claim to assessment and recommend a decision with a reason.
5. **Supervisor** (`kwame.boateng@claimtrack.demo`): open decision approvals; confirm the recommendation; look at the
   dashboard, the deadline monitor and the audit log (the whole story above should be there).
6. **Administrator** (`efua.owusu@claimtrack.demo`, at `/admin-login`): look at users, claim types and settings;
   confirm there is no way to open a claim's contents.
7. Try the wrong door: a customer at `/staff-login` should be refused with the same vague message as a wrong password.
8. Switch to dark mode and shrink the window below 640 pixels to see the customer tab bar.

## 7. What is not covered

Being clear about gaps is part of a test plan.

- **No browser test drives a whole claim from submission to closure.** The browser checks look at every screen
  (accessibility and layout) but do not click through a business journey. That journey is covered at API level
  (`claimWizard`, `staffWork`, `staffDecisions`, `informationRequests`) and screen by screen in the client tests.
- **No test forces a failure half-way through a change** to prove the matching audit entry disappears with it.
  The guarantee comes from the code structure (see section 4.7).
- **The rule "the last active claim type cannot be switched off"** is covered on screen (a refusal is shown kindly) but
  has no server test of its own.
- **No load or stress testing.** The system is built and tested for demonstration volumes.
- **No cross-browser, multi-version or real-device testing.** Phone layouts are tested by window size only, and the
  system was developed against PostgreSQL 17.
- **No virus scanning or malicious-document testing.** Uploads are checked by their first bytes, not scanned.
- **Colour contrast is not checked by the screen tests** (a simulated browser cannot compute colours); only the real
  browser checks do.
- **Timing.** `client/src/notifications/NotificationBell.test.tsx` depends on timing and could fail on a very slow
  computer; run it again before suspecting a real fault.
- **Test counts change.** The numbers in section 2 are from one run and will move as tests are added; the commands in
  section 3 always give the current figures.
