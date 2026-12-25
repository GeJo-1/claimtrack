/**
 * ============================================================
 * FILE: server/src/tests/routeGuards.test.ts
 * PURPOSE: Proves no route can be added without a sign-in or permission check, and that app.ts keeps its protective order.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): this test READS the route files like a checklist. For every address
 *   the server offers (router.get / post / put / patch / delete) it looks for a guard: either
 *   requirePermission(...) (signed in AND the role is allowed) or requireUser(...) (signed in). An address
 *   with neither fails the test and is named, so nobody can add an open door by accident. The login and
 *   register routes (routes/auth.ts) are the only deliberate exception, because nobody is signed in yet.
 *   A second group reads app.ts and checks the ORDER of the layers: security headers first, then the
 *   rate limits, then who-is-calling, then the forged-request check (CSRF), and only then the routes.
 *   Last come "not found" and the error handler. The order matters: a route mounted above the CSRF check
 *   would be unprotected.
 * RELATED REQUIREMENT: Section 5.1 (CSRF, rate limits, headers); Section 5.2 (role checks on EVERY protected route)
 * ============================================================
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// ------------------------------------------------------------
// SECTION 1: Finding the source files
// What it does: works out where server/src is, whether tests run from the root or from server/.
// ------------------------------------------------------------
function sourceFolder(): string {
  const candidates = [resolve(process.cwd(), 'src'), resolve(process.cwd(), 'server', 'src')];
  const found = candidates.find((folder) => existsSync(join(folder, 'routes')));
  if (!found) throw new Error('Could not find server/src/routes from ' + process.cwd());
  return found;
}

const SRC = sourceFolder();

// ------------------------------------------------------------
// SECTION 2: Reading the route declarations
// ------------------------------------------------------------
/** Routes in these files are public on purpose (nobody is signed in yet when they run). */
const PUBLIC_FILES = new Set(['auth.ts']);

/**
 * Single routes that are public on purpose, each with the reason. Adding to this list is a decision,
 * so it is deliberately short.
 *   - claimTypes.ts GET /  : the list of claim types (Motor, Fire...). Reference data only, no personal data.
 */
const PUBLIC_ROUTES = new Set(['claimTypes.ts: GET /']);

type Found = { file: string; method: string; path: string; guarded: boolean };

const DECLARATION = /\b(\w*[Rr]outer)\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]*)\3/g;
const GUARD = /\b(requirePermission|requireUser|requireAuth|requireRole)\s*\(/;
const FILE_WIDE_GUARD = /\b\w*[Rr]outer\.use\(\s*(requirePermission|requireAuth|requireRole)\b/;

function routeFiles(): string[] {
  return readdirSync(join(SRC, 'routes')).filter(
    (name) => name.endsWith('.ts') && !name.endsWith('.test.ts'),
  );
}

function readRoutes(file: string): Found[] {
  const text = readFileSync(join(SRC, 'routes', file), 'utf8');
  const matches = [...text.matchAll(DECLARATION)];
  const fileWide = text.search(FILE_WIDE_GUARD);

  return matches.map((match, index) => {
    const start = match.index ?? 0;
    const end = matches[index + 1]?.index ?? text.length;
    const guardedByFile = fileWide >= 0 && fileWide < start;
    return {
      file,
      method: (match[2] ?? '').toUpperCase(),
      path: match[4] ?? '',
      guarded: guardedByFile || GUARD.test(text.slice(start, end)),
    };
  });
}

const ALL = routeFiles().flatMap(readRoutes);

// ------------------------------------------------------------
// SECTION 3: The checks on the routes
// ------------------------------------------------------------
describe('every route has a guard', () => {
  it('found the route files (so the check below is not empty)', () => {
    const files = routeFiles();
    expect(files).toEqual(expect.arrayContaining(['auth.ts', 'audit.ts', 'staff.ts', 'claims.ts']));
    expect(ALL.length).toBeGreaterThan(20);
  });

  it('has no route without requirePermission or requireUser', () => {
    const open = ALL.map((route) => ({
      route,
      label: `${route.file}: ${route.method} ${route.path}`,
    }))
      .filter(
        ({ route, label }) =>
          !route.guarded && !PUBLIC_FILES.has(route.file) && !PUBLIC_ROUTES.has(label),
      )
      .map(({ label }) => label);
    expect(open, 'These routes have no sign-in or permission check').toEqual([]);
  });

  it('keeps the public exceptions to the sign-in routes and the claim-type list only', () => {
    expect([...PUBLIC_FILES]).toEqual(['auth.ts']);
    expect([...PUBLIC_ROUTES]).toEqual(['claimTypes.ts: GET /']);
  });
});

// ------------------------------------------------------------
// SECTION 4: The checks on app.ts (the order of the layers)
// ------------------------------------------------------------
describe('app.ts keeps its protective order', () => {
  const source = readFileSync(join(SRC, 'app.ts'), 'utf8');

  /** Where a line starts in app.ts; fails with a clear message if it has been removed. */
  function at(pattern: RegExp): number {
    const position = source.search(pattern);
    expect(position, `app.ts no longer contains ${pattern}`).toBeGreaterThanOrEqual(0);
    return position;
  }

  const mounts = [...source.matchAll(/app\.use\(\s*'\/api\/[\w-]+'\s*,\s*\w+Router\s*\)/g)].map(
    (match) => match.index ?? 0,
  );

  it('mounts routers at all', () => {
    expect(mounts.length).toBeGreaterThanOrEqual(6);
  });

  it('adds headers, then rate limits, then reads JSON, then finds out who is calling, then checks CSRF', () => {
    const helmet = at(/app\.use\(\s*helmet\(\)\s*\)/);
    const limiter = at(/app\.use\(\s*'\/api'\s*,\s*apiLimiter\s*\)/);
    const json = at(/app\.use\(\s*express\.json\(/);
    const session = at(/app\.use\(\s*loadSession\s*\)/);
    const csrf = at(/app\.use\(\s*'\/api'\s*,\s*csrfProtection\s*\)/);

    expect(helmet).toBeLessThan(limiter);
    expect(limiter).toBeLessThan(json);
    expect(json).toBeLessThan(session);
    expect(session).toBeLessThan(csrf);
  });

  it('puts every router after the CSRF check', () => {
    const csrf = at(/app\.use\(\s*'\/api'\s*,\s*csrfProtection\s*\)/);
    for (const mount of mounts) expect(mount).toBeGreaterThan(csrf);
  });

  it('puts the login and register limits before the auth router', () => {
    const login = at(/app\.use\(\s*'\/api\/auth\/login'\s*,\s*loginLimiter\s*\)/);
    const register = at(/app\.use\(\s*'\/api\/auth\/register'\s*,\s*registerLimiter\s*\)/);
    const authRouter = at(/app\.use\(\s*'\/api\/auth'\s*,\s*authRouter\s*\)/);
    expect(login).toBeLessThan(authRouter);
    expect(register).toBeLessThan(authRouter);
  });

  it('ends with "not found" and then the error handler', () => {
    const lastMount = Math.max(...mounts);
    const notFound = at(/app\.use\(\s*'\/api'\s*,\s*notFoundHandler\s*\)/);
    const errors = at(/app\.use\(\s*errorHandler\s*\)/);
    expect(notFound).toBeGreaterThan(lastMount);
    expect(errors).toBeGreaterThan(notFound);
  });
});
