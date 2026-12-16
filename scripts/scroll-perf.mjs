/* How smooth the landing page scrolls, measured.

   Walks the built landing page at a desktop size and a phone size with a
   steady stream of wheel steps, the way a reader scrolls, and records every
   frame: how long it took, which part of the page was on screen, and whether
   anything that should only move one way while scrolling down moved back
   (a jitter). Also counts how often the map's pieces changed state, since a
   piece popping up and back down again reads as a glitch.

   Prints a small table per size. It never fails the job: it is a measure,
   not a gate. Headless CI has no GPU, so absolute numbers are worse than on
   a laptop; compare runs with each other.

     npx vite build && node scripts/scroll-perf.mjs  */

/* global window, document, requestAnimationFrame, getComputedStyle, MutationObserver */

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(ROOT, 'dist/index.html'))) {
  console.error('scroll-perf: no dist/, run `npx vite build` first.');
  process.exit(2);
}

const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: 0, open: false } });
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch();

const SIZES = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  {
    name: 'phone',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  },
];

/* Runs in the page: one record per animation frame. */
function recorder() {
  const frames = [];
  const where = () => {
    const y = window.innerHeight / 2;
    for (const el of document.querySelectorAll('main section, section, [class*="sx-"]')) {
      if (!(el instanceof window.HTMLElement)) continue;
      if (el.tagName !== 'SECTION') continue;
      const r = el.getBoundingClientRect();
      if (r.top <= y && r.bottom >= y) {
        const c =
          [...el.classList].find((n) => n.startsWith('sx-') || n.startsWith('map-')) ??
          el.className;
        return String(c).slice(0, 18);
      }
    }
    return 'other';
  };
  const watched = () => {
    const out = {};
    const cam = document.querySelector('.map-camera');
    if (cam) {
      const m = new window.DOMMatrix(getComputedStyle(cam).transform);
      out.cam = m.a;
      out.camy = m.f;
    }
    for (const sel of ['.sx-hero', '.sx-count', '.map-scroll', '.sx-feats', '.sx-steps']) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const v = getComputedStyle(el).getPropertyValue(sel === '.map-scroll' ? '--map-p' : '--p');
      if (v) out[sel] = parseFloat(v);
    }
    return out;
  };
  let last = performance.now();
  const loop = (now) => {
    frames.push({ dt: now - last, y: window.scrollY, at: where(), w: watched() });
    last = now;
    if (!window.__perfStop) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.__perfFrames = frames;

  window.__pieceFlips = 0;
  new MutationObserver((list) => {
    for (const m of list) if (m.attributeName === 'class') window.__pieceFlips++;
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });

  window.__loaf = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        window.__loaf.push({
          d: Math.round(e.duration),
          block: Math.round(e.blockingDuration ?? 0),
          render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0),
          style: Math.round(
            e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
          ),
          y: window.scrollY,
        });
      }
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch {
    /* not supported */
  }
}

for (const size of SIZES) {
  const context = await browser.newContext({ ...size, name: undefined });
  const page = await context.newPage();
  await page.goto(`${base}/#/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.evaluate(recorder);

  const total = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  if (size.isMobile) {
    /* Touch scrolling arrives as many small, even steps. */
    for (let y = 0; y < total; y += 18) {
      await page.evaluate((to) => window.scrollTo(0, to), y);
      await page.waitForTimeout(16);
    }
  } else {
    await page.mouse.move(700, 450);
    for (let y = 0; y < total; y += 100) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(45);
    }
  }
  await page.waitForTimeout(800);
  const { frames, flips, loaf } = await page.evaluate(() => {
    window.__perfStop = true;
    return { frames: window.__perfFrames, flips: window.__pieceFlips, loaf: window.__loaf };
  });

  /* Per part of the page: frames, the slow ones, and backwards steps. */
  const parts = new Map();
  let prev = null;
  for (const f of frames) {
    const p = parts.get(f.at) ?? { n: 0, gaps: [], slow: 0, back: 0 };
    p.n++;
    p.gaps.push(f.dt);
    if (f.dt > 34) p.slow++;
    if (prev && f.y >= prev.y) {
      for (const k of Object.keys(f.w)) {
        if (k === 'cam' || k === 'camy') continue;
        const a = prev.w[k];
        const b = f.w[k];
        if (typeof a === 'number' && typeof b === 'number' && b < a - 0.002) p.back++;
      }
    }
    parts.set(f.at, p);
    prev = f;
  }
  console.log(
    `\n== ${size.name}: ${frames.length} frames, ${loaf.length} long frames, class changes ${flips}`,
  );
  console.log('part               frames   p50   p95   >34ms  backwards');
  for (const [at, p] of parts) {
    const s = p.gaps.sort((x, y) => x - y);
    const q = (k) => s[Math.min(s.length - 1, Math.floor(s.length * k))]?.toFixed(1);
    console.log(
      `${at.padEnd(18)} ${String(p.n).padStart(6)} ${q(0.5)?.padStart(5)} ${q(0.95)?.padStart(5)} ${String(p.slow).padStart(6)} ${String(p.back).padStart(9)}`,
    );
  }
  /* The map camera: how many frames it jumped by more than a small step. */
  let jumps = 0;
  let camFrames = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].w.camy;
    const b = frames[i].w.camy;
    if (typeof a === 'number' && typeof b === 'number' && a !== b) {
      camFrames++;
      if (Math.abs(b - a) > 12) jumps++;
    }
  }
  console.log(`map camera: moved on ${camFrames} frames, jumped >12px on ${jumps}`);
  const worst = loaf.sort((a, b) => b.d - a.d).slice(0, 6);
  console.log('worst long frames (ms, render ms, style+layout ms, scrollY):');
  for (const l of worst)
    console.log(`  ${l.d}  render ${l.render}  style ${l.style}  y ${Math.round(l.y)}`);
  await context.close();
}

await browser.close();
await server.close();
