/**
 * ============================================================
 * FILE: scripts/checkBudget.mjs
 * PURPOSE: The performance budget: fails when the built website grows past agreed sizes.
 * USED BY: "npm run perf" (which builds the website first, then runs this check).
 * HOW IT WORKS (plain English): 1) reads client/dist, the folder "vite build" produces
 *   2) finds which files index.html asks for on the very first visit (the "first download")
 *   3) measures each file the way a browser receives it, compressed (gzip)
 *   4) compares the sizes with the budgets below and prints PASS or FAIL for each
 *   5) checks the heavy 3D hero is NOT part of the first download
 *   Exit code 0 = all within budget, 1 = something is over (so a checker can stop a release).
 * RELATED REQUIREMENT: Section 6.2 (3D on the hero only); Section 6.4 (performance)
 * ============================================================
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { gzipSync } from 'node:zlib';
import console from 'node:console';
import process from 'node:process';

// ------------------------------------------------------------
// SECTION 1: The budgets (sizes are gzip kilobytes, as sent over the network)
// What it does: the limits we promise to stay within.
// Why: before lazy loading, the first download was 246 kB (JavaScript) and held every page.
//   Each limit leaves some room to grow, but not enough to hide a mistake such as importing
//   a heavy library into the first download. Tighten them if the real numbers stay lower.
// ------------------------------------------------------------
const BUDGET = {
  firstJs: 210, // all JavaScript the browser needs before the landing page can appear
  firstCss: 25, // all stylesheets in the first download
  pageChunk: 70, // any single lazy page (or shared piece of pages)
  heroChunk: 260, // the 3D hero, fetched on demand and only on the landing page
};

const DIST = fileURLToPath(new URL('../client/dist', import.meta.url));
const ASSETS = join(DIST, 'assets');

// ------------------------------------------------------------
// SECTION 2: Measuring files
// ------------------------------------------------------------

/** Size of a file as a browser receives it (gzip), in kilobytes. */
function gzipKb(file) {
  return gzipSync(readFileSync(file)).length / 1024;
}

/** Every file the first page load asks for: scripts, preloaded scripts and stylesheets. */
function firstDownloadFiles() {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8');
  const files = new Set();
  for (const tag of html.match(/<(?:script|link)\b[^>]*>/g) ?? []) {
    const address = /(?:src|href)="([^"]+)"/.exec(tag)?.[1];
    const rel = /rel="([^"]+)"/.exec(tag)?.[1] ?? '';
    const isScript = tag.startsWith('<script');
    const isNeeded = isScript || rel === 'modulepreload' || rel === 'stylesheet';
    if (address && isNeeded && address.includes('/assets/')) {
      files.add(address.split('/assets/')[1]);
    }
  }
  return files;
}

// ------------------------------------------------------------
// SECTION 3: Checking and reporting
// ------------------------------------------------------------
let failures = 0;

/** Prints one line and remembers if the limit was passed. */
function check(label, actualKb, limitKb) {
  const ok = actualKb <= limitKb;
  if (!ok) failures += 1;
  const sizes = `${actualKb.toFixed(1).padStart(7)} kB of ${String(limitKb).padStart(3)} kB`;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(44)} ${sizes}`);
}

/** Prints a yes/no line and remembers if the answer was no. */
function expect(label, ok, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `  (${detail})`}`);
}

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('client/dist was not found. Run "npm run perf", which builds the website first.');
  process.exit(1);
}

const allFiles = readdirSync(ASSETS);
const first = firstDownloadFiles();
const firstJs = [...first].filter((name) => name.endsWith('.js'));
const firstCss = [...first].filter((name) => name.endsWith('.css'));
const heroFiles = allFiles.filter((name) => name.startsWith('HeroScene-') && name.endsWith('.js'));
const lazyJs = allFiles.filter(
  (name) => name.endsWith('.js') && !first.has(name) && !heroFiles.includes(name),
);

console.log('\nClaimTrack performance budget (compressed sizes)\n');

// The first download
const firstJsKb = firstJs.reduce((sum, name) => sum + gzipKb(join(ASSETS, name)), 0);
const firstCssKb = firstCss.reduce((sum, name) => sum + gzipKb(join(ASSETS, name)), 0);
check('First download: JavaScript', firstJsKb, BUDGET.firstJs);
check('First download: stylesheets', firstCssKb, BUDGET.firstCss);

// The 3D hero: separate, on demand
expect('The 3D hero is its own download', heroFiles.length === 1, 'no separate hero file found');
expect(
  'The 3D hero is NOT in the first download',
  heroFiles.every((name) => !first.has(name)),
  'index.html asks for it',
);
for (const name of heroFiles) {
  check(`Hero (on demand): ${name.split('-')[0]}`, gzipKb(join(ASSETS, name)), BUDGET.heroChunk);

  // Second proof: the 3D engine's own text must be in the hero file and absent from the first
  // download. This only runs when the hero file really contains it, so it cannot pass by luck.
  const marker = 'WebGLRenderer';
  const inHero = readFileSync(join(ASSETS, name), 'utf8').includes(marker);
  if (inHero) {
    const leaked = firstJs.filter((file) =>
      readFileSync(join(ASSETS, file), 'utf8').includes(marker),
    );
    expect('No 3D engine code in the first download', leaked.length === 0, leaked.join(', '));
  }
}

// Every lazy page
console.log('');
for (const name of lazyJs.sort()) {
  check(
    `Page or shared piece: ${name.split('-')[0]}`,
    gzipKb(join(ASSETS, name)),
    BUDGET.pageChunk,
  );
}

const lazyTotalKb = lazyJs.reduce((sum, name) => sum + gzipKb(join(ASSETS, name)), 0);
console.log(
  `\nFor information: ${lazyJs.length} lazy files add up to ${lazyTotalKb.toFixed(1)} kB, ` +
    'downloaded a little at a time as people open pages.',
);
console.log(failures === 0 ? '\nAll within budget.\n' : `\n${failures} check(s) over budget.\n`);
process.exitCode = failures === 0 ? 0 : 1;
