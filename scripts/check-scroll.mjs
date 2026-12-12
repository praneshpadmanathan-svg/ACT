/* Proof that the landing page moves as you scroll.

   Opens the built page at a phone size and a desktop size, walks down it,
   and at each stop reads the transform and opacity of the things that are
   meant to move. It fails if any of them never changes, if the page ever
   scrolls sideways, or if anything throws. With reduced motion it checks the
   opposite: that the page lays out flat and everything is visible.

   It also prints a few small screenshots into the log as base64, between
   `SHOT <name>` and `END SHOT` lines, so a reviewer can see the frames
   without downloading anything.

   Needs `npx vite build` first, and Playwright's Chromium:

     npx vite build && node scripts/check-scroll.mjs  */

/* global document, window, getComputedStyle -- the callbacks passed to `page.evaluate` run in the browser. */

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(ROOT, 'dist/index.html'))) {
  console.error('check-scroll: no dist/, run `npx vite build` first.');
  process.exit(2);
}

const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: 0, open: false } });
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch();
const failures = [];

/* What should move, and the property that shows it. */
const PROBES = {
  heroArt: ['.sx-hero .lx-front .lx-svg', 'transform'],
  heroRoad: ['.sx-hero .lx-road', 'strokeDashoffset'],
  heroTitle: ['.sx-hero-copy', 'opacity'],
  heroPromise: ['.sx-w', 'opacity'],
  count: ['.sx-count-num', 'transform'],
  countText: ['.sx-count-num [aria-hidden]', 'text'],
  countTile: ['.sx-count-tile', 'opacity'],
  float: ['.sx-float-1', 'transform'],
  mapCamera: ['.map-camera', 'transform'],
  card: ['.sx-from-0', 'transform'],
  feature: ['.sx-feature', 'transform'],
  stepLine: ['.sx-steps-line', 'transform'],
  step: ['.sx-step', 'opacity'],
  askArt: ['.sx-ask .lx-front .lx-svg', 'transform'],
};

async function readProbes(page) {
  return page.evaluate((probes) => {
    const out = {};
    for (const [key, [sel, prop]] of Object.entries(probes)) {
      const el = document.querySelector(sel);
      if (!el) {
        out[key] = 'MISSING';
        continue;
      }
      if (prop === 'text') out[key] = el.textContent;
      else {
        const v = getComputedStyle(el)[prop];
        out[key] = prop === 'opacity' ? Number(v).toFixed(2) : v.replace(/(\d+\.\d{2})\d+/g, '$1');
      }
    }
    return out;
  }, PROBES);
}

/* The page eases toward each new scroll position over a few hundred
   milliseconds (see src/lib/scrub.tsx), so wait for it to arrive. */
const settle = (page) => page.waitForTimeout(700);

async function scrollToY(page, y) {
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await settle(page);
}

/** Scroll so the pinned section `sel` is `p` of the way through. */
async function pinTo(page, sel, p) {
  const y = await page.evaluate(
    ([sel, p]) => {
      const el = document.querySelector(sel);
      if (!el) return 0;
      const top = el.getBoundingClientRect().top + window.scrollY;
      return top + p * Math.max(0, el.offsetHeight - window.innerHeight);
    },
    [sel, p],
  );
  await scrollToY(page, y);
}

/** Scroll so the top of `sel` sits `frac` of the way down the screen. */
async function bringTo(page, sel, frac) {
  const y = await page.evaluate(
    ([sel, frac]) => {
      const el = document.querySelector(sel);
      if (!el) return 0;
      return el.getBoundingClientRect().top + window.scrollY - window.innerHeight * frac;
    },
    [sel, frac],
  );
  await scrollToY(page, y);
}

async function shot(page, name, quality) {
  const buf = await page.screenshot({ type: 'jpeg', quality });
  console.log(`SHOT ${name}`);
  const b64 = buf.toString('base64');
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log('END SHOT');
}

async function run(label, viewport, { reduced = false, quality = 45 } = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`uncaught: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && console.log(`console error: ${m.text()}`));

  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForSelector('.sx-hero');
  await page.waitForTimeout(1800);

  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(`\n== ${label} ${viewport.width}x${viewport.height}, page ${height}px tall`);

  if (reduced) {
    const flat = await readProbes(page);
    console.log(JSON.stringify(flat));
    if (flat.heroTitle !== '1.00') failures.push(`${label}: hero title hidden with reduced motion`);
    await bringTo(page, '.sx-count', 0.1);
    const counted = await readProbes(page);
    if (counted.countTile !== '1.00')
      failures.push(`${label}: stat tiles hidden with reduced motion`);
    await bringTo(page, '.sx-steps', 0.1);
    const steps = await readProbes(page);
    if (steps.step !== '1.00') failures.push(`${label}: steps hidden with reduced motion`);
    await shot(page, `${label}-steps`, quality);
    await context.close();
    return;
  }

  const stops = [
    ['hero 0', () => pinTo(page, '.sx-hero', 0), true],
    ['hero .2', () => pinTo(page, '.sx-hero', 0.2), false],
    ['hero .45', () => pinTo(page, '.sx-hero', 0.45), true],
    ['hero .75', () => pinTo(page, '.sx-hero', 0.75), true],
    ['count 0', () => pinTo(page, '.sx-count', 0), true],
    ['count .25', () => pinTo(page, '.sx-count', 0.25), false],
    ['count .5', () => pinTo(page, '.sx-count', 0.5), false],
    ['count .62', () => pinTo(page, '.sx-count', 0.62), false],
    ['count .85', () => pinTo(page, '.sx-count', 0.85), true],
    ['map .2', () => pinTo(page, '.map-scroll', 0.2), true],
    ['map .6', () => pinTo(page, '.map-scroll', 0.6), false],
    ['map 1', () => pinTo(page, '.map-scroll', 1), true],
    ['cards in', () => bringTo(page, '.sx-from-0', 0.95), true],
    ['cards set', () => bringTo(page, '.sx-from-0', 0.3), false],
    ['features in', () => bringTo(page, '.sx-feature', 0.9), true],
    ['features set', () => bringTo(page, '.sx-feature', 0.35), false],
    ['feats .3', () => pinTo(page, '.sx-feats', 0.3), false],
    ['feats .6', () => pinTo(page, '.sx-feats', 0.6), true],
    ['feats .95', () => pinTo(page, '.sx-feats', 0.95), true],
    ['steps .1', () => pinTo(page, '.sx-steps', 0.1), false],
    ['steps .25', () => pinTo(page, '.sx-steps', 0.25), false],
    ['steps .45', () => pinTo(page, '.sx-steps', 0.45), true],
    ['steps .9', () => pinTo(page, '.sx-steps', 0.9), true],
    ['ask in', () => bringTo(page, '.sx-ask', 0.8), false],
    ['ask mid', () => bringTo(page, '.sx-ask', 0.1), true],
  ];

  const seen = Object.fromEntries(Object.keys(PROBES).map((k) => [k, new Set()]));
  for (const [name, go, picture] of stops) {
    await go();
    const values = await readProbes(page);
    for (const [k, v] of Object.entries(values)) seen[k].add(v);
    console.log(`${name.padEnd(13)} ${JSON.stringify(values)}`);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (wide > 1) failures.push(`${label} at ${name}: page scrolls sideways by ${wide}px`);
    if (picture) await shot(page, `${label}-${name.replace(/[^a-z0-9]+/gi, '_')}`, quality);
  }

  for (const [k, values] of Object.entries(seen)) {
    if (values.has('MISSING')) failures.push(`${label}: ${PROBES[k][0]} is missing`);
    else if (values.size < 3)
      failures.push(`${label}: ${k} barely moved (${[...values].join(' | ')})`);
  }
  for (const e of errors) failures.push(`${label}: ${e}`);
  await context.close();
}

try {
  await run('phone', { width: 390, height: 844 }, { quality: 40 });
  await run('desktop', { width: 1440, height: 900 }, { quality: 32 });
  await run('phone-still', { width: 390, height: 844 }, { reduced: true, quality: 40 });
} finally {
  await browser.close();
  await new Promise((done) => server.httpServer.close(done));
}

if (failures.length) {
  console.error(`\ncheck-scroll: ${failures.length} problem(s)`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\ncheck-scroll: everything that should move, moves.');
