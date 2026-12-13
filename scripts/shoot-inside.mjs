/* Screenshots of the inside of the app, for review.

   Starts a fresh guest, walks the first-visit flow by pressing whatever
   button moves it on, then visits the main screens. Prints each frame into
   the log as base64 between `SHOT <name>` and `END SHOT`, like
   check-scroll.mjs. It fails only if a page throws.

     npx vite build && node scripts/shoot-inside.mjs  */

/* global window */

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(ROOT, 'dist/index.html'))) {
  console.error('shoot-inside: no dist/, run `npx vite build` first.');
  process.exit(2);
}

const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: 0, open: false } });
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch();
const errors = [];

async function shot(page, name, quality = 50) {
  await page.waitForTimeout(900);
  const buf = await page.screenshot({ type: 'jpeg', quality });
  console.log(`SHOT ${name}`);
  const b64 = buf.toString('base64');
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log('END SHOT');
}

/* The buttons that move the first-visit flow on, most specific first. */
const FORWARD = [
  'Next',
  'Continue',
  'Build my plan',
  'Set out',
  '1–3 months',
  'First time',
  '30',
  'English',
  'Skip for now',
];

async function pressForward(page) {
  for (const name of FORWARD) {
    const b = page.getByRole('button', { name, exact: true });
    if ((await b.count()) && (await b.first().isVisible())) {
      await b.first().click();
      return name;
    }
  }
  return null;
}

async function run(label, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    if (!window.sessionStorage.getItem('shoot-seeded')) {
      window.localStorage.clear();
      window.localStorage.setItem('act-command:guest', '1');
      window.sessionStorage.setItem('shoot-seeded', '1');
    }
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  await page.goto(`${base}/#/onboarding`);
  await page.waitForLoadState('networkidle');

  for (let i = 0; i < 20; i++) {
    const hash = await page.evaluate(() => window.location.hash);
    if (!hash.startsWith('#/onboarding')) break;
    await shot(page, `${label}-onboard_${String(i).padStart(2, '0')}`);
    const pressed = await pressForward(page);
    console.log(`${label} step ${i}: pressed ${pressed}`);
    if (!pressed) break;
  }
  await shot(page, `${label}-after-onboarding`);
  await page.waitForTimeout(2500);
  await shot(page, `${label}-story`);
  /* Close Wizzy's prologue so the screens underneath can be seen. */
  for (let i = 0; i < 3; i++) {
    const skip = page.getByRole('button', { name: /^Skip/ });
    if ((await skip.count()) && (await skip.first().isVisible())) await skip.first().click();
    await page.waitForTimeout(600);
  }

  for (const route of [
    'guide',
    'home',
    'path/english',
    'drills',
    'notes',
    'tests',
    'stats',
    'codex',
    'settings',
    'terms',
    'auth/signup',
  ]) {
    await page.goto(`${base}/#/${route}`);
    await page.waitForLoadState('networkidle');
    await shot(page, `${label}-${route.replace('/', '-')}`);
  }

  /* ACT Command is free: after 25 answers in a day, practice must stay open. */
  await page.evaluate(() => {
    const key = 'act-command:progress:v2:guest';
    const p = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    p.tally = p.tally ?? { daily: {} };
    p.tally.daily = { ...(p.tally.daily ?? {}), [day]: 25 };
    window.localStorage.setItem(key, JSON.stringify(p));
  });
  for (const route of ['home', 'drill/english', 'test/english', 'test/full']) {
    await page.goto(`${base}/#/${route}`);
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    const sealed = await page.getByText("today's 25 questions").count();
    const plus = await page.getByText('See Plus').count();
    console.log(`${label} free-check ${route}: seal x${sealed}, plus prompt x${plus}`);
    if (sealed || plus) errors.push(`${label} ${route}: a limit or Plus prompt is showing`);
    await shot(page, `${label}-after25-${route.replace('/', '-')}`);
  }
  await context.close();
}

await run('desktop', { width: 1440, height: 900 });
await run('phone', { width: 390, height: 844 });

await browser.close();
await server.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
