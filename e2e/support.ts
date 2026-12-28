/**
 * ============================================================
 * FILE: e2e/support.ts
 * PURPOSE: Shared helpers for the real-browser checks: the demo roles, finding pages, and the individual checks.
 * USED BY: auth.setup.ts, responsive.spec.ts, accessibility.spec.ts, screenshots.spec.ts
 * HOW IT WORKS (plain English): 1) ROLES lists the four demo accounts and the sign-in page each one uses (the
 *   password is the synthetic one from the seed data, not a real secret) 2) pagesFor() signs in as a role and follows the links it can
 *   see, so the tests visit every screen that role really has without a hand-written list 3) the checks
 *   look for a page wider than the screen, buttons and fields smaller than a fingertip (44 px), and
 *   errors in the browser console.
 * RELATED REQUIREMENT: Section 6.4 (no overflow, tap targets of 44 px, no console errors); Goal 2 (accessibility)
 * ============================================================
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Browser, BrowserContext, BrowserContextOptions, Page } from '@playwright/test';

// ------------------------------------------------------------
// SECTION 1: Where the app is, and who can sign in
// ------------------------------------------------------------
export const BASE_URL = 'http://localhost:5173';

/** The synthetic password from the seed data. It protects demo accounts only. */
export const DEMO_PASSWORD = 'ClaimTrack#2026';

// Each role signs in on its own page: customers, claims staff and administrators have separate doors.
export const ROLES = [
  { key: 'customer', label: 'Customer', email: 'kojo.appiah@claimtrack.demo', login: '/login' },
  {
    key: 'officer',
    label: 'Claims officer',
    email: 'kofi.asante@claimtrack.demo',
    login: '/staff-login',
  },
  {
    key: 'supervisor',
    label: 'Supervisor',
    email: 'kwame.boateng@claimtrack.demo',
    login: '/staff-login',
  },
  {
    key: 'admin',
    label: 'Administrator',
    email: 'efua.owusu@claimtrack.demo',
    login: '/admin-login',
  },
] as const;

/** The three sign-in pages. A page that sends a signed-in test to one of these has lost its session. */
export const LOGIN_PAGES: readonly string[] = ['/login', '/staff-login', '/admin-login'];

export type RoleKey = (typeof ROLES)[number]['key'];

/** The screen sizes from the brief: small phone, phone, tablet, small laptop. */
export const SIZES = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
] as const;

/** Pages anyone can open without signing in. */
export const PUBLIC_PAGES = [
  '/',
  '/login',
  '/register',
  '/staff-portal',
  '/staff-login',
  '/admin-login',
  '/privacy',
  '/no-such-page-for-the-test',
];

// ------------------------------------------------------------
// SECTION 2: Saved sign-ins
// ------------------------------------------------------------
export const AUTH_DIR = resolve(process.cwd(), 'e2e', '.auth');
export const authFile = (key: RoleKey): string => resolve(AUTH_DIR, `${key}.json`);
export const HOMES_FILE = resolve(AUTH_DIR, 'homes.json');

function homeOf(key: RoleKey): string {
  const homes = JSON.parse(readFileSync(HOMES_FILE, 'utf8')) as Record<string, string>;
  return homes[key] ?? '/';
}

/** Opens a browser window of a given size, signed in as `role` (or signed out when omitted). */
export function newContext(
  browser: Browser,
  size: { width: number; height: number },
  role?: RoleKey,
  extra: BrowserContextOptions = {},
): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: BASE_URL,
    viewport: size,
    ...(role ? { storageState: authFile(role) } : {}),
    ...extra,
  });
}

// ------------------------------------------------------------
// SECTION 3: Opening pages and listening for browser errors
// ------------------------------------------------------------
/** Browser messages that are expected and harmless. */
const IGNORED_ERRORS = [
  /status of 401/i, // a signed-out visitor asking "who am I?" is answered 401 on purpose
  /WebGL/i, // the 3D hero on the landing page when the test browser has no graphics card
  /GPU stall/i,
];

/** Starts collecting console errors for a page; the returned list fills up as the page runs. */
export function watchConsole(page: Page): { errors: string[] } {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (IGNORED_ERRORS.some((pattern) => pattern.test(text))) return;
    errors.push(`${new URL(page.url()).pathname} :: ${text.slice(0, 200)}`);
  });
  page.on('pageerror', (error) => {
    errors.push(`${new URL(page.url()).pathname} :: ${String(error.message).slice(0, 200)}`);
  });
  return { errors };
}

/** Waits for the page to finish loading and for the fade-in animations to end. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(700);
}

/** Goes to a page and waits for it to settle. Fails clearly if the saved sign-in no longer works. */
export async function openPage(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: 'load' });
  await settle(page);
  const landed = new URL(page.url()).pathname;
  if (LOGIN_PAGES.includes(landed) && path !== landed) {
    throw new Error(
      `${path} sent the browser to a sign-in page (${landed}). Run the command again to save a fresh sign-in.`,
    );
  }
}

// ------------------------------------------------------------
// SECTION 4: Finding every screen a role can reach
// ------------------------------------------------------------
const MAX_PAGES = 16;
const MAX_LOADS = 10;
const cache = new Map<RoleKey, string[]>();

/** A page address with record numbers replaced, so all claims count as one kind of page. */
export function shapeOf(path: string): string {
  return path
    .split('/')
    .map((part) => (part.length >= 12 && /\d/.test(part) && /^[\w-]+$/.test(part) ? ':id' : part))
    .join('/');
}

/** A short file-friendly name for a page: "/claims/new" becomes "claims-new". */
export function nameOf(path: string): string {
  const clean = shapeOf(path)
    .replace(/^\/|\/$/g, '')
    .replace(/:id/g, 'id')
    .replace(/[^\w]+/g, '-');
  return clean === '' ? 'home' : clean;
}

function wanted(href: string): string | null {
  const path = href.split('#')[0]?.split('?')[0] ?? '';
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  if (path === '/' || path.startsWith('/api') || path === '/design') return null;
  if (/^\/(logout|sign-?out)/.test(path) || /\.[a-z]{2,4}$/i.test(path)) return null;
  return path;
}

/**
 * Signs in as a role and follows the links it can see (home page first, then the pages those link to),
 * returning one address per kind of screen, up to a limit.
 */
export async function pagesFor(browser: Browser, key: RoleKey): Promise<string[]> {
  const cached = cache.get(key);
  if (cached) return cached;

  const home = homeOf(key);
  const context = await newContext(browser, { width: 1280, height: 800 }, key);
  const page = await context.newPage();
  const found = new Map<string, string>([[shapeOf(home), home]]);
  const queue: string[] = [home];
  let loads = 0;

  while (queue.length > 0 && loads < MAX_LOADS && found.size < MAX_PAGES) {
    const path = queue.shift();
    if (path === undefined) break;
    loads += 1;
    await openPage(page, path);
    const hrefs = await page.$$eval('a[href^="/"]', (links) =>
      links.map((link) => link.getAttribute('href') ?? ''),
    );
    for (const href of hrefs) {
      const next = wanted(href);
      if (next === null || found.size >= MAX_PAGES) continue;
      const shape = shapeOf(next);
      if (found.has(shape)) continue;
      found.set(shape, next);
      queue.push(next);
    }
  }

  await context.close();
  const pages = [...found.values()];
  cache.set(key, pages);
  return pages;
}

// ------------------------------------------------------------
// SECTION 5: The checks
// ------------------------------------------------------------
/** Describes content that sticks out past the right edge of the screen, or null when all is well. */
export async function overflowProblem(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const limit = doc.clientWidth;
    const extra = doc.scrollWidth - limit;

    const clippedByParent = (element: Element): boolean => {
      let parent = element.parentElement;
      while (parent && parent !== document.body) {
        if (getComputedStyle(parent).overflowX !== 'visible') return true;
        parent = parent.parentElement;
      }
      return false;
    };

    const culprits = [...document.body.querySelectorAll('*')]
      .map((element) => ({ element, box: element.getBoundingClientRect() }))
      .filter(({ element, box }) => {
        const style = getComputedStyle(element);
        return (
          box.width > 0 &&
          box.left < limit &&
          box.right > limit + 1 &&
          style.visibility !== 'hidden' &&
          style.opacity !== '0' &&
          style.position !== 'fixed' &&
          !clippedByParent(element)
        );
      })
      .sort((a, b) => b.box.right - a.box.right)
      .slice(0, 4)
      .map(({ element, box }) => {
        const classes =
          typeof element.className === 'string'
            ? element.className.trim().split(/\s+/).slice(0, 3).join('.')
            : '';
        return `${element.tagName.toLowerCase()}${classes ? '.' + classes : ''} (${Math.round(box.right - limit)}px too far)`;
      });

    if (extra <= 1 && culprits.length === 0) return null;
    return `${extra > 1 ? `the page scrolls sideways by ${extra}px; ` : ''}sticking out: ${culprits.join(', ') || 'unknown'}`;
  });
}

/** Lists visible buttons and fields smaller than 44 x 44 px (the size of a fingertip). */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const MIN = 44;
    const selector =
      'button, [role="button"], [role="combobox"], select, textarea, a.ct-btn, ' +
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])';
    const small: string[] = [];

    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')
        continue;
      if (element.closest('[aria-hidden="true"], [inert]')) continue;
      const box = element.getBoundingClientRect();
      if (box.width <= 2 || box.height <= 2) continue; // hidden helpers such as "skip to content"
      if (box.right <= 0 || box.left >= window.innerWidth) continue; // a closed menu off the side
      if (box.width >= MIN - 0.5 && box.height >= MIN - 0.5) continue;

      const name = (
        element.getAttribute('aria-label') ??
        element.textContent ??
        element.getAttribute('name') ??
        element.tagName
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 30);
      small.push(
        `${element.tagName.toLowerCase()} "${name}" is ${Math.round(box.width)}x${Math.round(box.height)}`,
      );
    }
    return small.slice(0, 8);
  });
}
