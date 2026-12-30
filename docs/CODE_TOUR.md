# ClaimTrack code tour

A guide for finding your way around the code. It answers two questions: **"I want to change X: which file do I
open?"** and **"what actually happens between a click in the browser and a row in the database?"**

You do not need to read every file. Every source file starts with a header comment (FILE, PURPOSE, USED BY, HOW IT
WORKS in plain English, RELATED REQUIREMENT), so when you open a file, the first ten lines tell you what it is for.
[`ARCHITECTURE.md`](ARCHITECTURE.md) explains the design; this document is the map.

## Contents

1. [The map in one picture](#1-the-map-in-one-picture)
2. [One request, from click to database](#2-one-request-from-click-to-database)
3. ["If you want to change X, open Y"](#3-if-you-want-to-change-x-open-y)
4. [Recipes for the most common changes](#4-recipes-for-the-most-common-changes)
5. [A suggested reading order](#5-a-suggested-reading-order)
6. [Where the tests live](#6-where-the-tests-live)

---

## 1. The map in one picture

```
claimtrack/
├─ shared/src/            RULES USED BY BOTH SIDES (change a rule here and the website and API both follow)
│   roles.ts  permissions.ts  claimStatus.ts  statusTransitions.ts  staffActions.ts
│   slaRules.ts  documents.ts  claimReference.ts  auditActions.ts  schemas/*.ts (Zod)
│
├─ server/src/            THE API
│   app.ts                the order in which every request is processed
│   middleware/           the "gates": session, CSRF, rate limits, permission check, validation, errors
│   routes/               the web addresses (thin: they check, then call a service)
│   auth/ claims/ documents/ staff/ users/ settings/ claimTypes/ ...   the services that do the real work
│   audit/writeAudit.ts   the one way an audit entry is written
│   sla/ dashboard/ insights/ reports/                                 calculations and exports
│   tests/                API tests against a real PostgreSQL database
│
├─ client/src/            THE WEBSITE
│   main.tsx  App.tsx  AppRoutes.tsx      start-up and the map of addresses to pages
│   auth/                 who is signed in, route guards, the three sign-in "doors"
│   layouts/              the frames around pages (public, sign-in, signed-in)
│   pages/                one file per screen
│   claims/  staff/  manage/  sla/  notifications/   pieces used by those screens
│   components/           the design system: Button, Input, Select, Modal, Toast, Icon ...
│   lib/                  api.ts (talks to the server), formatting, hooks
│   styles/index.css      fonts, colours, depth, the look of every control
│
├─ prisma/                schema.prisma (the tables), migrations/, seed/ (the synthetic demo data)
├─ e2e/                   real-browser checks (Playwright)
├─ scripts/               checkBudget.mjs (the download-size budget)
└─ docs/                  this documentation
```

The two folders to understand first are **`shared/src`** (the rules) and **`server/src/app.ts`** (the order of the
gates). Everything else is a screen, a service or a calculation that follows from those.

## 2. One request, from click to database

Example: a customer finishes the claim wizard and presses **Submit**.

```
 BROWSER
   StepReview.tsx             the customer presses "Submit"
   lib/api.ts                 sends POST /api/claims/:id/submit, with the session cookie and the CSRF token
        │
        ▼
 API  (server/src/app.ts: every request passes these gates, in this order)
   1. Helmet                  protective security headers
   2. requestId               a number that lets one request be traced
   3. rate limiters           slow down floods and password guessing
   4. express.json, cookies   read the body (up to 1 MB) and the cookie
   5. Cache-Control: no-store private data is never cached
   6. middleware/session.ts   who is calling? (from the cookie)
   7. middleware/csrf.ts      is the CSRF token right?
   8. routes/customerClaims.ts
        requirePermission('claim:edit:own-draft')    signed in AND allowed? (middleware/authorize.ts)
        validateBody(...)                            does the data match the shared Zod schema?
        │
        ▼
   9. claims/submitClaim.ts   the service. Inside ONE database transaction it:
        • loads the draft that belongs to this customer (claims/ownClaim.ts; someone else's draft = "not found")
        • checks both tick-boxes and that nothing is missing
        • takes the next reference number from the year counter (ReferenceCounter table)
        • updates the claim and writes the timeline event
        • writes the audit entry (audit/writeAudit.ts) in the same transaction
        │
        ▼
  10. the route returns JSON       any error goes to middleware/errorHandler.ts and comes back
        │                         as the standard JSON error
        ▼
 BROWSER
   ClaimSubmittedPage.tsx     shows the reference number and "what happens next"
```

Three things to notice:

- **Routes are thin.** A route file says who may call it and what shape the data must have, then hands over to a
  service. The rules are in the service.
- **The change and its audit entry travel together** inside one database transaction.
- **The website never decides anything the server does not also check.** The website hides a button for convenience;
  the server refuses the request anyway.

The exact middleware order is protected by a test (`server/src/tests/routeGuards.test.ts`), so nobody can accidentally
mount a router before the CSRF check.

## 3. "If you want to change X, open Y"

### Look and feel

| I want to change...                                                  | Open                                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| The brand name, tagline or any colour                                | `client/src/brand.config.ts` (`applyBrand.ts` copies it to CSS variables)      |
| The fonts, the shadows and depth, how buttons, fields and menus look | `client/src/styles/index.css`                                                  |
| A shared building block (button, field, card, pop-up, toast)         | `client/src/components/`                                                       |
| Which icons exist                                                    | `client/src/components/Icon.tsx` (one list of allowed icons)                   |
| How things move                                                      | `client/src/motion.config.ts`                                                  |
| The words on the public landing page                                 | `client/src/pages/landing/landingContent.ts` (layout: `pages/LandingPage.tsx`) |
| The staff portal page                                                | `client/src/pages/StaffPortalPage.tsx`                                         |
| The header, menu and footer after sign-in                            | `client/src/layouts/AppShell.tsx` (menus per role are `NAV_BY_ROLE` there)     |
| The staff sidebar links                                              | `client/src/layouts/StaffSidebar.tsx` (`STAFF_NAV`, `SUPERVISOR_NAV`)          |
| The customer's phone tab bar                                         | `client/src/layouts/customerTabs.ts` and `CustomerTabBar.tsx`                  |
| The privacy notice and its version                                   | `client/src/pages/PrivacyPage.tsx` and `shared/src/legal.ts`                   |

### The customer's journey

| I want to change...                                                    | Open                                                                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The steps of the claim wizard                                          | `shared/src/wizard.ts`; the screens are `client/src/claims/Step*.tsx`                                      |
| What counts as a valid answer (dates, plates, loss, policy number)     | `shared/src/schemas/claimWizard.ts`                                                                        |
| What happens on the server when a claim is started, saved or submitted | `server/src/routes/customerClaims.ts` and `server/src/claims/submitClaim.ts`                               |
| The format of the claim reference (`CLM-2026-000123`)                  | `shared/src/claimReference.ts`                                                                             |
| The tracker and the "what happens next" words                          | `client/src/claims/statusJourney.ts`                                                                       |
| Which file types, how large, how many                                  | `shared/src/documents.ts`                                                                                  |
| How an upload is checked and stored                                    | `server/src/documents/fileType.ts`, `uploadDocument.ts`, `storage.ts`                                      |
| A customer's reply to a request for information                        | `server/src/claims/respondToInformationRequest.ts`; screen `client/src/claims/InformationRequestPanel.tsx` |
| Deleting a draft                                                       | `server/src/claims/deleteDraft.ts`                                                                         |
| Which claim types and documents exist at the start                     | `prisma/seed/referenceData.ts`                                                                             |

### Working a claim (officers and supervisors)

| I want to change...                                       | Open                                                                                                                                      |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Which status can follow which, and who may make each move | `shared/src/statusTransitions.ts`                                                                                                         |
| What this person may do to this claim right now           | `shared/src/staffActions.ts`                                                                                                              |
| The queue's filters, sorting and search                   | `shared/src/schemas/staff.ts`, `server/src/staff/queueQuery.ts`, `client/src/staff/queueParams.ts`, `client/src/pages/StaffQueuePage.tsx` |
| The claim workspace screen                                | `client/src/pages/StaffClaimPage.tsx` and the panels in `client/src/staff/workspace/`                                                     |
| Taking and assigning claims                               | `server/src/staff/assignClaim.ts`; board: `client/src/pages/AssignmentBoardPage.tsx`                                                      |
| Changing a status                                         | `server/src/staff/changeStatus.ts`                                                                                                        |
| Internal notes                                            | `server/src/staff/addNote.ts`                                                                                                             |
| Asking the customer for information                       | `server/src/staff/requestInformation.ts`                                                                                                  |
| The officer's recommendation                              | `server/src/staff/recommendDecision.ts`                                                                                                   |
| The supervisor's final answer                             | `server/src/staff/resolveDecision.ts`; pop-ups `client/src/staff/workspace/DecisionModals.tsx`                                            |
| The document checklist and "how complete" figure          | `server/src/staff/checklist.ts`                                                                                                           |

### Oversight and reports

| I want to change...                                 | Open                                                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A number on the management dashboard                | `server/src/dashboard/buildDashboard.ts`; screen `client/src/pages/ManagementDashboardPage.tsx` |
| The charts                                          | `client/src/manage/charts.tsx`                                                                  |
| Bottlenecks and review flags (and their thresholds) | `server/src/insights/buildInsights.ts`; screen `client/src/pages/InsightsPage.tsx`              |
| The default deadline rules                          | `shared/src/slaRules.ts`                                                                        |
| How the deadline clock is worked out                | `server/src/sla/slaClock.ts` (rules and holidays are read by `loadSlaConfig.ts`)                |
| The deadline ring and its words                     | `client/src/sla/SlaBadge.tsx`                                                                   |
| What gets written to the audit log                  | `server/src/audit/writeAudit.ts` and the list in `shared/src/auditActions.ts`                   |
| The audit screen and its export                     | `server/src/routes/audit.ts`; `client/src/pages/AuditLogPage.tsx`                               |
| CSV files                                           | `server/src/reports/csv.ts` (also protects against spreadsheet formulas)                        |

### Administration

| I want to change...                           | Open                                                                                            |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Creating, deactivating and resetting accounts | `server/src/users/adminUsers.ts`; screen `client/src/pages/AdminUsersPage.tsx`                  |
| The one-time password format                  | `server/src/security/temporaryPassword.ts`                                                      |
| Claim type names, descriptions and checklists | `server/src/claimTypes/claimTypeSettings.ts`; screen `client/src/pages/AdminClaimTypesPage.tsx` |
| Deadline rules and public holidays            | `server/src/settings/adminSettings.ts`; screen `client/src/pages/AdminSettingsPage.tsx`         |

### Security and access

| I want to change...                         | Open                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Who may do what                             | `shared/src/permissions.ts` (the only place)                                              |
| Which sign-in page each role uses           | `client/src/auth/portals.ts` and `shared/src/schemas/auth.ts`                             |
| Password rules                              | `shared/src/schemas/auth.ts` (hashing: `server/src/security/password.ts`)                 |
| Sign-in, lockout, sessions                  | `server/src/auth/login.ts`, `sessions.ts`, `sessionCookie.ts`, `security/sessionToken.ts` |
| Which claims a person may see               | `server/src/auth/claimAccess.ts` and `server/src/claims/ownClaim.ts`                      |
| CSRF and rate limits                        | `server/src/middleware/csrf.ts` and `rateLimit.ts`                                        |
| The settings read from `.env`               | `server/src/config/env.ts`                                                                |
| How the website protects and sends requests | `client/src/lib/api.ts`                                                                   |
| Route guards on the website                 | `client/src/auth/RouteGuards.tsx` and `homeFor.ts`                                        |

### Data

| I want to change...     | Open                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| A table or a column     | `prisma/schema.prisma`, then `npm run db:migrate` to create a migration                       |
| The demo data           | `prisma/seed/` (`claimPlan.ts` is the list of the 54 demo claims; `users.ts` the 15 accounts) |
| The database connection | `server/src/db/prisma.ts`                                                                     |

## 4. Recipes for the most common changes

Each recipe lists every place that has to change. The tests fail, or the code will not compile, if one is missed.

**Add a new permission**

1. Add its name to `PERMISSIONS` in `shared/src/permissions.ts` and give it to the right roles.
2. Guard the route with `requirePermission('your:permission')` in the route file.
3. Add the route to the cases in `server/src/tests/permissionMatrix.test.ts`.
4. Update the matrix in `README.md` if it changes who can do what.

**Add a new claim status**

1. Add it to `shared/src/claimStatus.ts` (with its label) and to the `ClaimStatus` list in `prisma/schema.prisma`,
   then create a migration. `server/src/tests/enumSync.test.ts` fails if the two lists differ.
2. Place it in the table in `shared/src/statusTransitions.ts`.
3. The compiler will now demand a style for it in `client/src/components/StatusPill.tsx`.
4. Describe it for the customer in `client/src/claims/statusJourney.ts`.

**Add a new audit action**

1. Add it to `shared/src/auditActions.ts` (with a plain-English label) and to `AuditAction` in `prisma/schema.prisma`, then
   create a migration. Earlier migrations (for example `..._add_user_password_reset_action`) show the pattern.
2. Call `writeAudit` with it, inside the same transaction as the change.

**Add a new API route**

1. Write the rules for its input in `shared/src/schemas/`.
2. Put the work in a service under `server/src/<area>/`.
3. Add the route file entry with `requirePermission(...)` (or `requireUser`) and `validateBody(...)`.
   `routeGuards.test.ts` fails for any route without a guard.
4. If it changes data, write the audit entry in the same transaction.

**Add a new page**

1. Create the page in `client/src/pages/` (copy a similar one; pages load their data with `useApiData` or
   `useStaffData` and show loading, error-with-retry and empty states).
2. Register it in `client/src/AppRoutes.tsx` inside the right guard, loaded lazily like the others.
3. Add a menu link in `AppShell.tsx` (and `StaffSidebar.tsx` for staff pages).
4. Run `npm run perf` to confirm the page stays inside the download budget.

**Change a colour, font or the general look**

- Colours: `client/src/brand.config.ts`. Fonts, shadows, buttons and fields: `client/src/styles/index.css`.
  Run the accessibility checks afterwards (`npm run e2e -- accessibility`), because they test colour contrast.

## 5. A suggested reading order

If you have an hour:

1. `shared/src/roles.ts`, then `permissions.ts`: who the four roles are and what each may do.
2. `shared/src/claimStatus.ts`, then `statusTransitions.ts`: the life of a claim.
3. `server/src/app.ts`: the order of the gates.
4. `server/src/middleware/authorize.ts` and `validate.ts`: the two gates every route uses.
5. `server/src/routes/customerClaims.ts`, then `server/src/claims/submitClaim.ts`: a route and its service.
6. `server/src/audit/writeAudit.ts`: how accountability works.
7. `prisma/schema.prisma`: the tables.
8. `client/src/AppRoutes.tsx`, then `client/src/pages/MyClaimsPage.tsx`: how a screen is built.
9. `client/src/staff/workspace/` and `client/src/pages/StaffClaimPage.tsx`: the busiest screen.

## 6. Where the tests live

| Kind          | Folder                     | What it covers                                                           |
| ------------- | -------------------------- | ------------------------------------------------------------------------ |
| Shared rules  | `shared/src/**/*.test.ts`  | Permission matrix, status moves, Zod schemas                             |
| API           | `server/src/tests/`        | Every route against a real PostgreSQL test database                      |
| Screens       | `client/src/**/*.test.tsx` | Components and pages with Testing Library, plus axe accessibility checks |
| Real browser  | `e2e/`                     | Accessibility and responsive checks in Chrome for every screen           |
| Download size | `scripts/checkBudget.mjs`  | The performance budget                                                   |

[`TEST_PLAN.md`](TEST_PLAN.md) describes what is tested, how to run it, and what is not covered.
