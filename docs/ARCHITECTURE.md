# ClaimTrack architecture

This document explains how ClaimTrack is built and why. It is written for a lecturer, a supervisor or a new
developer who wants to understand the whole system without reading every file. Plain English comes first; technical
names follow where they help.

> ClaimTrack is a demonstration prototype that uses synthetic data only. Section 13 lists, honestly, what it does
> **not** do.

## Contents

1. [What it is and the four goals](#1-what-it-is-and-the-four-goals)
2. [Technology and the reasons for it](#2-technology-and-the-reasons-for-it)
3. [System overview](#3-system-overview)
4. [Project layout](#4-project-layout)
5. [How one request travels](#5-how-one-request-travels)
6. [Data model](#6-data-model)
7. [Security design](#7-security-design)
8. [The claim lifecycle](#8-the-claim-lifecycle)
9. [The two-step decision workflow](#9-the-two-step-decision-workflow)
10. [The deadline (SLA) clock and settings](#10-the-deadline-sla-clock-and-settings)
11. [Frontend architecture](#11-frontend-architecture)
12. [Auditing](#12-auditing)
13. [Known limitations and honest notes](#13-known-limitations-and-honest-notes)

---

## 1. What it is and the four goals

ClaimTrack is a web application for managing insurance claims from first notification to closure. Four kinds of
people use it: **customers**, **claims officers**, **supervisors** and **administrators**.

The design follows four goals from the research proposal. Each goal shaped specific technical choices.

| Goal                                   | What it means                                                     | Main technical consequences                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Traceability**                       | A customer can always see where a claim is and what happens next. | Unique reference numbers, a fixed list of claim statuses, a timeline of claim events, a "what happens next" panel.            |
| **Accessibility**                      | Anyone, on any device, can use it.                                | Mobile-first layouts, semantic HTML, keyboard support, light and dark themes, automated axe checks in unit and browser tests. |
| **Operational visibility**             | Supervisors can see the workload and where claims get stuck.      | Dashboard, deadline (SLA) monitor, bottleneck timings, CSV reports, all computed from real records.                           |
| **Accountability and data protection** | Every action is attributable; people see only what they should.   | Role permissions enforced on the server, an append-only audit log, ownership checks, private document storage.                |

## 2. Technology and the reasons for it

| Choice                                                                             | Why                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **TypeScript everywhere** (strict settings)                                        | One language for website, API and shared rules. The compiler catches whole classes of mistakes before the code runs.                                                                             |
| **npm workspaces monorepo** (`client`, `server`, `shared`)                         | The three packages are developed and tested together and can share code without publishing anything.                                                                                             |
| **A `shared` package** (Zod schemas, roles, permissions, statuses, deadline rules) | The website and the API use the _same_ definitions. They cannot drift apart, so a rule changed once is changed everywhere.                                                                       |
| **React 19 + Vite**                                                                | A mainstream, fast way to build the interface, with quick reloads while developing.                                                                                                              |
| **Tailwind CSS v4 with custom design tokens**                                      | A consistent, custom look (spacing, radii, shadows, colours, dark mode) without a stock component-library appearance.                                                                            |
| **Fraunces and Geologica, self-hosted**                                            | Fraunces, a serif with the feel of a well-printed agreement, for headlines; Geologica, a clean modern sans-serif, for everything else. Self-hosting means no request to an outside font service. |
| **Hand-drawn SVG charts**                                                          | No chart library to download, and full control over accessibility and style.                                                                                                                     |
| **Express 5**                                                                      | A small, well-known web framework. Async errors reach the error handler automatically.                                                                                                           |
| **PostgreSQL + Prisma**                                                            | A real relational database with constraints, transactions and triggers; Prisma gives typed queries and versioned migrations.                                                                     |
| **Zod**                                                                            | One schema describes both the shape of data and its error messages; used for forms and for API validation.                                                                                       |
| **Argon2id**                                                                       | A modern, memory-hard password hashing method.                                                                                                                                                   |
| **Cookie sessions stored in the database**                                         | A session can be ended on the server at any time (for example when an account is deactivated); nothing sensitive sits in the browser.                                                            |
| **Vitest, Testing Library, Supertest, axe-core, Playwright**                       | Unit, component, API, accessibility and real-browser tests.                                                                                                                                      |

## 3. System overview

```
 ┌──────────────────────────────┐
 │  Browser (React website)     │   Customer · Claims officer · Supervisor · Administrator
 │  client/                     │
 └──────────────┬───────────────┘
                │  HTTPS (JSON), cookie session + CSRF token
                ▼
 ┌──────────────────────────────┐        ┌──────────────────────────────┐
 │  API (Express)               │        │  shared/                     │
 │  server/                     │◄──────►│  roles · permissions ·       │
 │  middleware → routes →       │  both  │  statuses · Zod schemas ·    │
 │  services                    │  import│  deadline rules              │
 └───────┬──────────────┬───────┘        └──────────────────────────────┘
         │ Prisma       │ file system
         ▼              ▼
 ┌───────────────┐  ┌─────────────────────┐
 │  PostgreSQL   │  │  Private upload     │
 │  (claims,     │  │  folder (outside    │
 │  users, audit │  │  any public path)   │
 │  log ...)     │  └─────────────────────┘
 └───────────────┘
```

In development, the website runs on port 5173 and the API on port 4000. The website calls the API under `/api`.

## 4. Project layout

```
claimtrack/
├─ client/     The website
├─ server/     The API
├─ shared/     Code imported by both sides
├─ prisma/     Database schema, migrations and demo (seed) data
├─ e2e/        Playwright browser checks and the screenshot script
├─ scripts/    checkBudget.mjs (download-size budget)
└─ docs/       Documentation
```

The `shared` package is imported as TypeScript source (there is no separate build step for it), so a change there is
seen by both sides immediately.

Every source file begins with the same header comment:

```
FILE:                 where it is
PURPOSE:              what it is for
USED BY:              who calls it
HOW IT WORKS:         the logic in plain English
RELATED REQUIREMENT:  which requirement it serves
```

and long files are divided with section comments. `docs/CODE_TOUR.md` is a guided map of the files.

## 5. How one request travels

Every action in the website becomes a request to the API. The API treats all requests in the same way.

1. **Helmet** adds protective security headers.
2. A **request ID** is attached so a problem can be traced.
3. **Rate limiters** slow down abuse: one for the whole API, a stricter one for sign-in, and one for registration.
4. The JSON body is read (limited to 1 MB) and cookies are parsed.
5. Every `/api` response is marked **`Cache-Control: no-store`** so private data is never kept by the browser or a proxy.
6. **`loadSession`** reads the session cookie and finds the signed-in user, if any.
7. **CSRF protection** checks the request token on every `/api` call that changes data.
8. The **router** for the area takes over, for example `/api/claims`, `/api/staff` or `/api/users`.
9. `requireUser` and **`requirePermission(...)`** check that the person is signed in and holds the needed permission.
   If not, the answer is 401 (not signed in) or 403 (not allowed).
10. **`validateBody`** checks the incoming data against the shared Zod schema. Bad data is refused with a clear message.
11. A **service function** does the real work. For anything that changes data it runs inside a database
    **transaction**, and the matching **audit entry is written inside the same transaction** (`writeAudit`), so a
    change and its record either both happen or neither does.
12. The route returns the result as JSON.
13. If anything throws, the **error handler** turns it into a clean response. Expected problems use an `AppError`
    with a status code; unexpected ones return a generic message and never leak internal details.

Unknown URLs go to a not-found handler, and `GET /api/health` is a public check that the API is alive.

A route that forgets its permission check is caught by an automated test (`routeGuards.test.ts`), which reads the
route files and fails if a protected route has no guard.

## 6. Data model

The database is defined in `prisma/schema.prisma`. In words:

| Model                  | What it holds                                                                                                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User**               | An account: name, email, password hash, role (`CUSTOMER`, `CLAIMS_OFFICER`, `SUPERVISOR`, `ADMIN`) and status (active or deactivated).                                                 |
| **CustomerProfile**    | The extra details for a customer account.                                                                                                                                              |
| **Session**            | A signed-in session: its CSRF token and its expiry times.                                                                                                                              |
| **ClaimType**          | A kind of claim the customer can start.                                                                                                                                                |
| **RequiredDocument**   | One item on the document checklist of a claim type.                                                                                                                                    |
| **Claim**              | The claim itself: unique reference (for example `CLM-2026-000050`), customer, type, status, priority, assigned officer, incident details and the key dates used by the deadline clock. |
| **ClaimDocument**      | An uploaded file: its stored (random) name, type, size and which checklist item it answers.                                                                                            |
| **InformationRequest** | A question from staff to the customer, and the customer's reply.                                                                                                                       |
| **InternalNote**       | A note visible to staff only, never to the customer.                                                                                                                                   |
| **Decision**           | The officer's recommendation and the supervisor's resolution (approved, declined or sent back), plus the reason shown to the customer.                                                 |
| **ClaimEvent**         | One line in the claim's timeline, shown to the customer and staff.                                                                                                                     |
| **AuditLog**           | The permanent record of who did what and when. Append-only (see section 12).                                                                                                           |
| **Notification**       | An in-app message for a user.                                                                                                                                                          |
| **OutboxMessage**      | A _simulated_ email or text message. Nothing is actually sent.                                                                                                                         |
| **AppSetting**         | Stored settings. The deadline rules live here under the key `sla.rules`.                                                                                                               |
| **PublicHoliday**      | Dates that do not count as working days in the deadline clock.                                                                                                                         |
| **ReferenceCounter**   | Hands out the next number for claim references without gaps or duplicates.                                                                                                             |

Main relationships, in short: a customer **has many** claims; a claim **belongs to** a claim type and **may be
assigned to** an officer; a claim **has many** documents, information requests, notes, decisions and events;
claim types **have many** required documents.

Database rules that do not depend on the application code:

- The claim reference and the user email are **unique**.
- Statuses, roles and audit actions are **enumerations**, so a misspelt value cannot be stored.
- The lists of roles, claim statuses and audit actions exist twice, in the database and in `shared`. A test
  (`enumSync.test.ts`) fails if the two ever differ.
- The audit log is protected by a **database trigger** that refuses every `UPDATE` and `DELETE`.

## 7. Security design

| Topic                        | What the system does                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Passwords**                | Hashed with Argon2id. Plain passwords are never stored or logged.                                                                                                                                                                                                                                                                                                                        |
| **Sessions**                 | Stored in the database. A session ends after **45 minutes without activity** or **8 hours in total**. Signing out ends it on the server. Changing a password ends the person's _other_ sessions.                                                                                                                                                                                         |
| **CSRF**                     | Each session has its own random token, sent by the website in the `X-CSRF-Token` header on every change request. The server refuses a request without the right token.                                                                                                                                                                                                                   |
| **Headers**                  | Helmet sets the standard protective headers.                                                                                                                                                                                                                                                                                                                                             |
| **Rate limiting**            | Separate limits for the API as a whole, for sign-in and for registration.                                                                                                                                                                                                                                                                                                                |
| **Account lockout**          | After **5 failed sign-ins within 15 minutes** the account is locked for the rest of that window.                                                                                                                                                                                                                                                                                         |
| **Three doors**              | Customers, staff and administrators have separate sign-in pages, and the server checks that the account belongs to the door used.                                                                                                                                                                                                                                                        |
| **Permissions**              | Defined once in `shared/src/permissions.ts`; enforced by `requirePermission` on every protected route; proven by a test over the whole matrix. The website only _hides_ buttons for convenience: the server is what actually decides.                                                                                                                                                    |
| **Ownership**                | A customer asking for a claim that is not theirs gets "not found", exactly as if it did not exist, so claim references cannot be guessed.                                                                                                                                                                                                                                                |
| **Administrator separation** | The administrator role holds no claim permissions at all.                                                                                                                                                                                                                                                                                                                                |
| **Uploads**                  | Only PDF, JPG and PNG are accepted. The file's real type is checked from its first bytes ("magic bytes"), not just its name. Files are stored under random names in a private folder that is not served by the website. Downloads go through the API, which checks the permission each time. There is a limit of 15 files per claim, and customers can hold at most 5 unfinished drafts. |
| **Caching**                  | `Cache-Control: no-store` on every API response.                                                                                                                                                                                                                                                                                                                                         |
| **Input validation**         | Every request body is validated against a shared Zod schema before any work begins.                                                                                                                                                                                                                                                                                                      |
| **Errors**                   | The API never returns stack traces or internal messages.                                                                                                                                                                                                                                                                                                                                 |
| **Secrets**                  | Kept in `.env` (never committed). Only `.env.example`, without real values, is in the repository.                                                                                                                                                                                                                                                                                        |

## 8. The claim lifecycle

A claim moves through these statuses:

```
DRAFT → SUBMITTED → UNDER_REVIEW ⇄ INFORMATION_REQUESTED
                         │
                         ▼
                    ASSESSMENT → DECISION_PENDING → APPROVED  ┐
                         ▲              │                      ├→ SETTLEMENT_RECORDED → CLOSED
                         └─ sent back ──┘          DECLINED  ┘
```

- **DRAFT**: the customer is still filling it in. Only the owner can see, edit or delete a draft.
- **SUBMITTED**: sent in, waiting for an officer to take it.
- **UNDER_REVIEW**: an officer is working on it. If more is needed, the officer asks the customer
  (**INFORMATION_REQUESTED**); when the customer replies, review continues.
- **ASSESSMENT** and **DECISION_PENDING**: the officer assesses the claim and recommends a decision, which waits for
  the supervisor.
- **APPROVED** or **DECLINED**: the supervisor's final decision. A supervisor can also send the claim back to
  assessment.
- **SETTLEMENT_RECORDED** and **CLOSED**: the outcome is recorded (no money moves in this prototype) and the claim
  is closed.

The exact list of allowed moves is a single table, `TRANSITIONS`, in `shared/src/statusTransitions.ts`. The API
refuses any move that is not in that table, and the website uses the same table to offer only the valid next steps.
Each move writes a timeline event and an audit entry in the same transaction, and tells the customer through a
notification.

## 9. The two-step decision workflow

No claim is decided automatically, and no single person decides alone.

1. A **claims officer** recommends approval or decline. A written reason is required.
2. A **supervisor** reviews the recommendation and then either **confirms** it, **overrides** it (with a reason), or
   **sends the claim back** for more assessment.
3. If the claim is declined, the reason is shown to the customer in plain language. Internal notes never are.
4. An approval records the date on which the insurer accepted liability (`liabilityAdmittedAt`). This date starts the
   discharge-voucher deadline in section 10.

Only the permission `decision:resolve` can make step 2, and only supervisors hold it. A test confirms that officers,
customers and administrators are all refused.

## 10. The deadline (SLA) clock and settings

The proposal's case company works to service targets: after liability is admitted the insurer has a number of
working days to issue the discharge voucher, and after the voucher is signed a number of working days to pay.
ClaimTrack shows the time left to the target that is running.

- **Default rules** (kept in `shared/src/slaRules.ts`): the discharge voucher is due **3 working days after liability
  is admitted**; payment is due **5 working days after the voucher is signed**. A claim turns **amber** when 2
  working days or fewer are left and **red** at 1 or fewer. After the due date it is shown as overdue.
- **No clock** runs before liability is admitted or once payment has been recorded.
- **Working days** are Monday to Friday, minus the public holidays held in the database. The rules can also be set to
  count calendar days instead.
- **Settings**: an administrator can change the targets and manage holidays on the Settings page. The rules are
  stored as the `sla.rules` setting.
- **When it is computed**: on every request, from the claim's key dates. Nothing is cached, so changing a rule
  immediately changes every running claim.
- The same shared function is used by the dashboard, the monitor, the claim page and the CSV reports, so they always
  agree.

The target values and the holiday list are assumptions for the demonstration (see section 13).

## 11. Frontend architecture

**Routing and roles.** Each role has its own home: customers `/claims`, officers and supervisors `/staff`, and
administrators `/admin`. A `RequireRole` guard wraps each area. Someone who opens a page they may not use sees a
designed "no access" page in place; unknown addresses show a designed "not found" page. Pages are loaded on demand
(lazy loading), so a customer never downloads the staff or administrator code. The 3D landing-page object is loaded
on demand as well. A budget script (`npm run perf`) fails if the download gets too large.

**Talking to the API.** One small `api` helper adds the CSRF token and handles errors. The hook
`useApiData(path)` returns `{ loading, data, error, reload }`, so every page handles the "loading", "error with a
Try again button" and "nothing here yet" states the same way.

**Design system.** Colours, text sizes, radii and shadows are defined once as Tailwind tokens (for example
`text-display`, `rounded-card`, `shadow-raised`) and a few shared classes (`ct-btn`, `ct-field`, `ct-nav`).
Reusable components (Button, Input, Select, Card, Modal, ConfirmDialog, DatePicker, StatusPill, Toast, Skeleton,
ErrorState, EmptyState, Icon) give every page the same look and behaviour. Dark mode is a `dark` class on the page.
The chosen theme is kept in the browser only.

**Layouts.** `AppShell` provides the header, the main menu, the notification bell and the footer. Staff pages add a
`StaffSidebar`. On a phone, customers also get a fixed bottom tab bar (`CustomerTabBar`: My claims, New claim,
Notifications, Profile). It is hidden inside the claim wizard so it never covers the form. Each destination appears
once per screen size, so screen readers never meet duplicate links.

**Charts.** Bar, line and ring charts are drawn directly as SVG with text alternatives, so they are accessible and
need no extra download.

**Accessibility.** Forms have labels and error text tied to fields; focus is managed in dialogs; motion respects
the reduced-motion setting; unit tests run axe on pages, and the browser tests run axe (including colour contrast)
on the main screens.

**Notifications.** A bell shows the unread count and the notifications page lists the latest messages. The count is
refreshed about once a minute.

## 12. Auditing

The audit log answers "who did what, to which record, and when".

- Each entry records the person, the action (one of 26 named actions), the record concerned and a time.
- The entry is written **in the same transaction** as the change itself. If the change fails and is rolled back, the
  audit entry disappears with it, so the log never describes something that did not happen.
- The table is **append-only**. A database trigger refuses any update or delete, even from the application account.
- Supervisors and administrators can read and filter the log and export it as a CSV file.
- Tests check that important actions produce the expected entry, that nothing sensitive is stored, and that the log
  cannot be edited (see `TEST_PLAN.md`, section 4.7).

## 13. Known limitations and honest notes

ClaimTrack is a prototype built to demonstrate a design. These are the things it knowingly does not do, or does in a
simplified way. They are listed so nobody has to discover them by accident.

### Security and accounts

- **Database account.** The application's database account owns the tables. A production system would use a
  separate, more restricted account for the running application.
- **Rate limits** are held in the API's memory. They reset when the API restarts and are not shared between several
  copies of the API.
- **No email verification and no self-service password reset.** Administrators create accounts and issue temporary
  passwords. A temporary password is shown once, and the person is **not** forced to change it at first sign-in.
  The administrator who creates or resets an account therefore knows the password until the person changes it.
- **No self-service unlock** after a lockout; it ends after the 15-minute window.
- **Sign-up reveals** whether an email address already exists. Registration allows about 5 sign-ups per hour per
  address.
- **A sign-in at the wrong door** still counts toward lockout.
- **Accounts are never deleted**, only deactivated. Claims held by a deactivated officer stay assigned until a
  supervisor reassigns them.
- **`/manage` is shared** by supervisors and administrators. The administrator sign-in link is visible in the public
  footers.
- **Password change** keeps the current session and ends the person's other sessions.
- **No four-eyes rule** beyond the two-step decision: a supervisor can confirm a recommendation they made
  themselves as an officer.
- **Dependency warnings.** Four high-severity `npm audit` items remain. They come from two problems in the Prisma
  command-line tooling and can only be fixed by upgrading to Prisma 8, which was deliberately not done.

### Files

- **No virus scanning.** Uploads are checked by type signature, not scanned.
- **Local disk storage.** Documents are kept on the API's disk, not in cloud storage.
- **Signature-only check.** A file with a correct signature but damaged content is accepted.
- **The 15-file and 5-draft limits** are not race-proof: two simultaneous requests could slip past by one.
- **Seeded storage** is shared between the development and test databases.

### Behaviour of the claim process

- **No payments** and **no automatic decisions**, by design.
- **The 365-day incident window** (how old an incident may be) is a choice made for the demo.
- **Auto-save** only saves steps that are valid.
- **The confirmation "email"** is simulated in the outbox table; nothing is sent.
- **A reply to an information request cannot be edited** after it is sent.
- **Approval stamps `liabilityAdmittedAt`**, which starts the discharge-voucher deadline.
- **No screen or route records "discharge voucher signed"**; the date exists in the data but is not entered through
  the interface.
- **No "SLA risk" chip** in the officer queue.
- **Claim types cannot be created or deleted** (their codes are fixed). The last active type cannot be switched off,
  but that rule has no server test of its own. A claim type's checklist is limited to 20 items, and an item that
  has uploaded files cannot be removed.
- **Brand name and colours are not editable** in settings (descoped).
- **No `/403` address.** The designed "no access" page is shown in place of the page.
- **No separate team-workload page** with per-officer ageing; workload is shown on the assignment board and the
  dashboard.
- **The customer tab bar is hidden** inside the claim wizard.

### Deadline clock and reporting

- **The NIC "3 days" target** is counted as working days; this is an assumption.
- **Holiday dates are provisional**; Eid dates depend on moon sighting. There is no cap on the number of holidays.
- **Dashboard and insights** are aggregated in the application code, not in SQL. That is fine for demo volumes but
  would need moving to the database at scale.
- **Flag thresholds** on the insights page are our own choices. **Bottleneck timings** depend on the seeded history.
- **The seed row `nic_sla`** is not used; the loader reads `sla.rules`.
- **Screen times use the device clock** while the CSV reports use UTC.

### Auditing and privacy

- **Not audited:** viewing or exporting the audit log or the CSV reports; reading notifications; staff reading the
  workspace or queue.
- **The document viewer** reuses the audit action `DOCUMENT_DOWNLOADED`.
- **Workspace audit history** is shown only to roles with `audit:view`.
- **The audit CSV** is capped at 5,000 rows and leaves out the raw before/after values.
- **Profile audit entries** list which fields changed, not the values.
- **The privacy notice** has not been reviewed by a lawyer, and there is no retention schedule or self-service
  deletion.
- **`GET /api/claim-types` is public**, so the sign-up page can list claim types.

### Interface and testing

- **Notifications** are capped at 50 and polled every 60 seconds.
- **The theme preference** is stored in the browser (localStorage). The `themePreference` column in the database is
  unused.
- **axe unit tests cannot check colour contrast**; the browser tests do.
- **The browser tests** visit notification pages, which marks notifications as read: run `npm run db:reset` before a
  demonstration or before taking screenshots.
- **The client test suite** takes about nine minutes and the browser checks about 22, and `NotificationBell.test` is
  timing-sensitive.
- **No test forces a failure half-way through a change** to prove that its audit entry is rolled back with it. The
  guarantee comes from writing both inside one transaction.
- **Demo shortcuts** fill in the email only. The comment in `.env.example` mentions a "one-click Demo login", but
  the real feature is those email shortcuts, controlled by the website build (`VITE_DEMO_MODE` or development mode).
