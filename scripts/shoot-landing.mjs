/* Screenshots of the landing page's opening scene, for review.

   The scene is driven by scroll position and timers, so a single screenshot
   of the page says little about it. This takes a series instead: the title
   card mid-play, the landscape once it has risen in, the traveller at each of
   the four roads' signposts and at the end, the page below, and the still
   frame shown with reduced motion. On a desktop window and a phone-sized one.

   It also fails on any uncaught error while doing so, which is the one part
   of this that is a check rather than a picture. Console errors are listed.

   Needs `npx vite build` first, and Playwright's Chromium. In CI the pictures
   are uploaded as the `landing-screenshots` artifact. Locally:

     npx vite build && node scripts/shoot-landing.mjs   # writes to shots/  */

import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, process.env.SHOTS_DIR ?? 'shots');

if (!existsSync(join(ROOT, 'dist/index.html'))) {
  console.error('shoot-landing: no dist/ — run `npx vite build` first.');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: 0, open: false } });
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch();
const errors = [];

/** Scroll so the traveller is `p` of the way along the road. */
async function walkTo(page, p) {
  await page.evaluate((p) => {
    const section = document.querySelector('.road-scene');
    const stage = document.querySelector('.scene-stage');
    const travel = section.offsetHeight - stage.clientHeight;
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + travel * p);
  }, p);
  /* A few frames for the handler, and the flag's raise to finish. */
  await page.waitForTimeout(900);
}

async function shoot(name, viewport, { reduce = false } = {}) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: viewport.width < 600 ? 2 : 1,
    reducedMotion: reduce ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: uncaught: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) console.warn(`${name}: ${r.status()} for ${r.url().split('?')[0]}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.warn(`${name}: console error: ${m.text().slice(0, 300)}`);
  });
  const file = (label) => join(OUT, `${name}-${label}.png`);

  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  if (!reduce) {
    await page.waitForTimeout(450);
    await page.screenshot({ path: file('0-intro-early') });
    await page.waitForTimeout(750);
    await page.screenshot({ path: file('1-intro-late') });
    await page.waitForTimeout(2600);
  } else {
    await page.waitForTimeout(1200);
  }
  await page.screenshot({ path: file('2-opening') });
  if (reduce) {
    await page.screenshot({ path: file('3-page'), fullPage: true });
    await ctx.close();
    return;
  }

  const stops = [
    ['3-english', 0.18],
    ['4-reading', 0.38],
    ['5-math', 0.58],
    ['6-science', 0.78],
    ['7-summit', 0.99],
  ];
  for (const [label, p] of stops) {
    await walkTo(page, p);
    await page.screenshot({ path: file(label) });
  }

  /* The page under the scene, once its sections have risen in. */
  await page.evaluate(() => {
    const section = document.querySelector('.road-scene');
    window.scrollTo(0, section.offsetTop + section.offsetHeight - 120);
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: file('8-below') });

  /* Smoothness, roughly: frame gaps while scrolling the whole road. A CI
     machine renders in software, so this is a floor, not what a phone does. */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  const gaps = await page.evaluate(async () => {
    const section = document.querySelector('.road-scene');
    const end = section.offsetHeight;
    const out = [];
    let last = performance.now();
    for (let y = 0; y < end; y += 24) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      out.push(now - last);
      last = now;
    }
    out.sort((a, b) => a - b);
    return {
      frames: out.length,
      median: out[Math.floor(out.length / 2)],
      p95: out[Math.floor(out.length * 0.95)],
    };
  });
  console.log(
    `${name}: ${gaps.frames} frames scrolling the road, median ${gaps.median.toFixed(1)}ms, 95th ${gaps.p95.toFixed(1)}ms`,
  );
  await ctx.close();
}

try {
  await shoot('desktop', { width: 1440, height: 900 });
  await shoot('phone', { width: 390, height: 844 });
  await shoot('desktop-still', { width: 1440, height: 900 }, { reduce: true });
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

console.log(`shoot-landing: pictures in ${OUT}`);
if (errors.length) {
  console.error('shoot-landing: errors on the page:\n  ' + errors.join('\n  '));
  process.exit(1);
}
