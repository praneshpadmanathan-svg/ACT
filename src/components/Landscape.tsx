/* A mountain range at dusk, drawn in code, for the landing page.

   Seven layers, each its own full-screen SVG so the browser can move it on
   the compositor: sky, stars, sun, three ridges, a summit with a road winding
   up to it, and a dark foreground with pines. The ridges are generated from a
   fixed seed, so the drawing is the same on every visit, and because it is
   vector it is sharp on a 4K screen and weighs a few kilobytes.

   It reads `--p` from whichever section it sits in. The stylesheet moves each
   layer at its own rate, which is where the depth comes from, and draws the
   road as the reader scrolls. `variant="night"` is the same range later on,
   with the road finished and a flag on the summit. */

import type { CSSProperties, ReactNode } from 'react';

const W = 1600;
const H = 900;

/* A small seeded generator, so the mountains never change between visits. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Peak {
  x: number;
  height: number;
  width: number;
}

/** Heights along a ridge line, by midpoint displacement plus any peaks. */
function ridgeHeights(seed: number, base: number, amp: number, rough: number, peaks: Peak[] = []) {
  const n = 128;
  const r = rng(seed);
  const ys = new Array<number>(n + 1).fill(base);
  ys[0] = base + (r() - 0.5) * amp;
  ys[n] = base + (r() - 0.5) * amp;
  let step = n;
  let scale = amp;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) {
      ys[i] = ((ys[i - half] ?? base) + (ys[i + half] ?? base)) / 2 + (r() - 0.5) * scale;
    }
    step = half;
    scale *= rough;
  }
  return ys.map((y, i) => {
    const x = (i / n) * W;
    let lift = 0;
    for (const p of peaks) lift += p.height * Math.exp(-(((x - p.x) / p.width) ** 2));
    return y - lift;
  });
}

const toPath = (ys: number[]) =>
  `M0,${H} ` +
  ys.map((y, i) => `L${((i / (ys.length - 1)) * W).toFixed(1)},${y.toFixed(1)}`).join(' ') +
  ` L${W},${H} Z`;

const heightAt = (ys: number[], x: number) => {
  const f = (x / W) * (ys.length - 1);
  const i = Math.floor(f);
  const a = ys[i] ?? 0;
  const b = ys[i + 1] ?? a;
  return a + (b - a) * (f - i);
};

/** Pines standing on a ridge. */
function pines(seed: number, ys: number[], count: number, size: number) {
  const r = rng(seed);
  let d = '';
  for (let k = 0; k < count; k++) {
    const x = r() * W;
    const h = size * (0.6 + r() * 0.8);
    const w = h * 0.34;
    const y = heightAt(ys, x) + 4;
    d += `M${(x - w).toFixed(1)},${y.toFixed(1)} L${x.toFixed(1)},${(y - h).toFixed(1)} L${(x + w).toFixed(1)},${y.toFixed(1)} Z `;
  }
  return d;
}

const SUMMIT: Peak = { x: 1060, height: 300, width: 150 };

const far = ridgeHeights(11, 560, 140, 0.56, [{ x: 330, height: 90, width: 160 }]);
const mid = ridgeHeights(29, 630, 150, 0.55, [{ x: 1380, height: 70, width: 140 }]);
const summit = ridgeHeights(5, 690, 110, 0.52, [SUMMIT]);
const near = ridgeHeights(47, 770, 90, 0.5);
const front = ridgeHeights(83, 860, 60, 0.5);

const peakY = heightAt(summit, SUMMIT.x);

/* The road, from the bottom of the frame up to the summit. */
const ROAD = `M720,${H} C980,850 560,800 820,745 S1140,690 900,620 S1010,520 960,${(peakY + 120).toFixed(0)} S1050,${(peakY + 40).toFixed(0)} ${SUMMIT.x},${(peakY + 4).toFixed(0)}`;

const stars = (() => {
  const r = rng(3);
  return Array.from({ length: 110 }, () => ({
    x: r() * W,
    y: r() * 470,
    s: 0.6 + r() * 1.6,
    o: 0.3 + r() * 0.7,
    g: Math.floor(r() * 3),
  }));
})();

function Layer({ name, children, i }: { name: string; children: ReactNode; i: number }) {
  return (
    <div className={`lx-layer lx-${name}`} style={{ '--li': i } as CSSProperties}>
      <svg
        className="lx-svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        focusable="false"
      >
        {children}
      </svg>
    </div>
  );
}

export function Landscape({ variant = 'dusk' }: { variant?: 'dusk' | 'night' }) {
  const night = variant === 'night';
  return (
    <div className={`lx lx--${variant}`} aria-hidden="true">
      <div className="lx-sky" />

      <Layer name="stars" i={0}>
        {[0, 1, 2].map((g) => (
          <g key={g} className={`lx-twinkle lx-twinkle-${g}`}>
            {stars
              .filter((s) => s.g === g)
              .map((s, k) => (
                <circle key={k} cx={s.x} cy={s.y} r={s.s} fill="#fff6e0" opacity={s.o} />
              ))}
          </g>
        ))}
      </Layer>

      <Layer name="sun" i={1}>
        <defs>
          <radialGradient id={`lx-glow-${variant}`}>
            <stop offset="0" stopColor={night ? '#f4f1ff' : '#fff1c4'} stopOpacity="1" />
            <stop offset="0.12" stopColor={night ? '#dcd6ff' : '#ffc76a'} stopOpacity="0.95" />
            <stop offset="0.3" stopColor={night ? '#8d86d6' : '#ff8a3d'} stopOpacity="0.35" />
            <stop offset="1" stopColor={night ? '#2b2a6a' : '#ff5a2a'} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle
          cx={night ? 420 : 860}
          cy={night ? 200 : 520}
          r={night ? 260 : 420}
          fill={`url(#lx-glow-${variant})`}
        />
        <circle
          cx={night ? 420 : 860}
          cy={night ? 200 : 520}
          r={night ? 34 : 62}
          fill={night ? '#f6f3ff' : '#fff0c0'}
        />
      </Layer>

      <Layer name="far" i={2}>
        <path d={toPath(far)} fill={night ? '#2c2a55' : '#a2627a'} />
      </Layer>
      <div className="lx-mist lx-mist-1" />

      <Layer name="mid" i={3}>
        <path d={toPath(mid)} fill={night ? '#1f1d40' : '#6c3e62'} />
      </Layer>

      <Layer name="summit" i={4}>
        <defs>
          <linearGradient id={`lx-rock-${variant}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={night ? '#2a2850' : '#55305a'} />
            <stop offset="0.5" stopColor={night ? '#171533' : '#3a2145'} />
          </linearGradient>
        </defs>
        <path d={toPath(summit)} fill={`url(#lx-rock-${variant})`} />
        {/* Snow on the peak. */}
        <path
          d={`M${SUMMIT.x - 54},${peakY + 58} L${SUMMIT.x - 18},${peakY + 22} L${SUMMIT.x},${peakY} L${SUMMIT.x + 26},${peakY + 26} L${SUMMIT.x + 62},${peakY + 64} L${SUMMIT.x + 30},${peakY + 50} L${SUMMIT.x + 8},${peakY + 62} L${SUMMIT.x - 20},${peakY + 46} Z`}
          fill={night ? '#c9c6ee' : '#f3d3c2'}
          opacity="0.85"
        />
        <path className="lx-road-glow" d={ROAD} pathLength={1000} />
        <path className="lx-road" d={ROAD} pathLength={1000} />
        <g className="lx-flag" transform={`translate(${SUMMIT.x} ${peakY + 2})`}>
          <line x1="0" y1="0" x2="0" y2="-74" stroke="#f6e7c1" strokeWidth="3" />
          <path className="lx-flag-cloth" d="M0,-74 L58,-60 L0,-44 Z" fill="#f2c14e" />
        </g>
      </Layer>
      <div className="lx-mist lx-mist-2" />

      <Layer name="near" i={5}>
        <path d={toPath(near)} fill={night ? '#100f26' : '#24132c'} />
        <path d={pines(7, near, 46, 46)} fill={night ? '#100f26' : '#24132c'} />
      </Layer>

      <Layer name="front" i={6}>
        <path d={toPath(front)} fill={night ? '#07061a' : '#110812'} />
        <path d={pines(19, front, 26, 120)} fill={night ? '#07061a' : '#110812'} />
      </Layer>
    </div>
  );
}
