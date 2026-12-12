/* A mountain range at dawn, drawn in code, for the landing page.

   Each layer is its own full-screen SVG, so the browser moves it on the
   compositor: sky, the last stars, thin cloud bands lit from below, the sun
   just clearing the far range, five ridges fading into the haze, a summit
   with a road and its landmarks winding up to it, and a foreground of pines.

   The light is worked out from where the sun sits. Every ridge has a rim of
   light along its top that is brightest near the sun, and the slopes that
   face the sun carry a warm facet. Gullies cut down the summit, and snow
   lies on its peak with a shaded side. All of it comes from fixed seeds, so
   the drawing is the same on every visit, and because it is vector it stays
   sharp on any screen and weighs a few kilobytes.

   It reads `--p` from whichever section it sits in; the stylesheet moves
   each layer at its own rate. `variant="morning"` is the same range an hour
   later, for the end of the page: the sun higher, the road finished, a flag
   on the summit. */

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

const N = 256;

/** Heights along a ridge line, by midpoint displacement plus any peaks. */
function ridgeHeights(seed: number, base: number, amp: number, rough: number, peaks: Peak[] = []) {
  const r = rng(seed);
  const ys = new Array<number>(N + 1).fill(base);
  ys[0] = base + (r() - 0.5) * amp;
  ys[N] = base + (r() - 0.5) * amp;
  let step = N;
  let scale = amp;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < N; i += step) {
      ys[i] = ((ys[i - half] ?? base) + (ys[i + half] ?? base)) / 2 + (r() - 0.5) * scale;
    }
    step = half;
    scale *= rough;
  }
  return ys.map((y, i) => {
    const x = (i / N) * W;
    let lift = 0;
    for (const p of peaks) lift += p.height * Math.exp(-(((x - p.x) / p.width) ** 2));
    return y - lift;
  });
}

const xAt = (i: number) => (i / N) * W;
const f1 = (n: number) => n.toFixed(1);

/** The ridge as a filled shape down to the bottom of the frame. */
const fill = (ys: number[]) =>
  `M0,${H} ` + ys.map((y, i) => `L${f1(xAt(i))},${f1(y)}`).join(' ') + ` L${W},${H} Z`;

/** The ridge's top edge alone, for its rim of light. */
const edge = (ys: number[]) => 'M' + ys.map((y, i) => `${f1(xAt(i))},${f1(y)}`).join(' L');

const heightAt = (ys: number[], x: number) => {
  const f = (x / W) * (ys.length - 1);
  const i = Math.floor(f);
  const a = ys[i] ?? 0;
  const b = ys[i + 1] ?? a;
  return a + (b - a) * (f - i);
};

/** Light on the slopes that face a sun at `sunX`: a band under the crest
 *  that is deep where the slope turns toward the sun and thins to nothing
 *  where it turns away. Its lower edge is smoothed, so it reads as light
 *  falling across rock rather than as a row of steps. */
function facets(ys: number[], sunX: number, depth: number) {
  const raw = ys.map((y, i) => {
    const a = ys[Math.max(0, i - 1)] ?? y;
    const b = ys[Math.min(ys.length - 1, i + 1)] ?? y;
    const dy = (b - a) / 2;
    const toward = xAt(i) < sunX ? dy : -dy;
    return Math.max(0, Math.min(1, toward / 3.2));
  });
  let w = raw;
  for (let pass = 0; pass < 3; pass++) {
    w = w.map((_, i) => {
      let sum = 0;
      let n = 0;
      for (let k = -5; k <= 5; k++) {
        const v = w[i + k];
        if (v === undefined) continue;
        sum += v;
        n++;
      }
      return sum / n;
    });
  }
  const top = ys.map((y, i) => `${f1(xAt(i))},${f1(y)}`);
  const bottom = ys.map((y, i) => `${f1(xAt(i))},${f1(y + depth * (w[i] ?? 0))}`).reverse();
  return `M${top.join(' L')} L${bottom.join(' L')} Z`;
}

/** Gullies running down from the crest, each wandering a little. */
function gullies(seed: number, ys: number[], from: number, to: number, count: number, len: number) {
  const r = rng(seed);
  let d = '';
  for (let k = 0; k < count; k++) {
    let x = from + r() * (to - from);
    let y = heightAt(ys, x) + 3;
    const L = len * (0.4 + r() * 0.8);
    d += `M${f1(x)},${f1(y)}`;
    for (let s = 0; s < 7; s++) {
      x += (r() - 0.5) * 16;
      y += L / 7;
      d += ` L${f1(x)},${f1(y)}`;
    }
    d += ' ';
  }
  return d;
}

/** A pine in tiers, wider at the bottom, standing at (x, y). */
function pine(x: number, y: number, h: number, r: () => number) {
  const tiers = 3 + Math.floor(r() * 2);
  const w = h * (0.26 + r() * 0.08);
  let d = `M${f1(x - h * 0.02)},${f1(y)} L${f1(x + h * 0.02)},${f1(y)} L${f1(x + h * 0.02)},${f1(y - h * 0.2)} L${f1(x - h * 0.02)},${f1(y - h * 0.2)} Z `;
  for (let t = 0; t < tiers; t++) {
    const top = y - h + (t * h * 0.62) / tiers;
    const base = top + h * 0.42;
    const tw = w * (0.45 + (0.55 * (t + 1)) / tiers);
    d += `M${f1(x - tw)},${f1(base)} L${f1(x)},${f1(top)} L${f1(x + tw)},${f1(base)} Z `;
  }
  return d;
}

/** A stand of pines along a ridge, in clumps rather than evenly spread. */
function forest(seed: number, ys: number[], clumps: number, size: number) {
  const r = rng(seed);
  let d = '';
  for (let c = 0; c < clumps; c++) {
    const cx = r() * W;
    const n = 2 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) {
      const x = cx + (r() - 0.5) * size * 2.2;
      d += pine(x, heightAt(ys, x) + size * 0.12, size * (0.55 + r() * 0.8), r);
    }
  }
  return d;
}

/** Long cloud bands, flat underneath and gently heaped on top, the way
 *  high cloud lies at dawn. The top is a sum of two slow waves, so it rolls
 *  rather than bristles. */
function clouds(seed: number, count: number, top: number, bottom: number) {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    const cx = r() * W;
    const cy = top + r() * (bottom - top);
    const len = 260 + r() * 640;
    const thick = 6 + r() * 12;
    const k1 = 2 + r() * 3;
    const k2 = 6 + r() * 5;
    const p1 = r() * 6.28;
    const p2 = r() * 6.28;
    const pts = 48;
    let up = '';
    let down = '';
    for (let i = 0; i <= pts; i++) {
      const t = i / pts;
      const env = Math.sin(Math.PI * t) ** 0.55;
      const roll = 0.72 + 0.22 * Math.sin(t * k1 * 3.14 + p1) + 0.12 * Math.sin(t * k2 * 3.14 + p2);
      const x = cx - len / 2 + t * len;
      up += `${i ? ' L' : 'M'}${f1(x)},${f1(cy - env * thick * roll)}`;
      down = ` L${f1(x)},${f1(cy + env * thick * 0.18)}` + down;
    }
    return { d: up + down + ' Z', o: 0.3 + r() * 0.45 };
  });
}

/* ------------------------------------------------------------- the range */

const SUMMIT: Peak = { x: 1060, height: 300, width: 150 };

const RIDGES = {
  haze: ridgeHeights(71, 545, 90, 0.55, [{ x: 520, height: 40, width: 220 }]),
  far: ridgeHeights(11, 585, 140, 0.56, [{ x: 330, height: 90, width: 160 }]),
  mid: ridgeHeights(29, 650, 150, 0.55, [{ x: 200, height: 70, width: 140 }]),
  summit: ridgeHeights(5, 700, 110, 0.53, [SUMMIT, { x: 880, height: 70, width: 90 }]),
  near: ridgeHeights(47, 785, 90, 0.5),
  front: ridgeHeights(83, 870, 60, 0.5),
};

const peakY = heightAt(RIDGES.summit, SUMMIT.x);

/* The road, as cubic pieces, from the bottom of the frame to the summit. */
type Pt = [number, number];
type Piece = [Pt, Pt, Pt, Pt];
const ROAD_PIECES: Piece[] = [
  [
    [720, H],
    [980, 850],
    [560, 800],
    [820, 745],
  ],
  [
    [820, 745],
    [1080, 690],
    [1140, 690],
    [900, 625],
  ],
  [
    [900, 625],
    [700, 570],
    [1010, 520],
    [960, peakY + 120],
  ],
  [
    [960, peakY + 120],
    [910, peakY + 72],
    [1050, peakY + 40],
    [SUMMIT.x, peakY + 4],
  ],
];
const ROAD =
  `M720,${H} ` +
  ROAD_PIECES.map(
    ([, a, b, c]) => `C${a.map(f1).join(',')} ${b.map(f1).join(',')} ${c.map(f1).join(',')}`,
  ).join(' ');

/* The landmarks: a lamp at the end of each piece of road, lit as the road
   reaches it. `at` is how far along the road (0 to 1) each one sits. */
const LAMPS = ROAD_PIECES.slice(0, -1).map((piece, i) => ({
  p: piece[3],
  at: (i + 1) / ROAD_PIECES.length,
}));

const stars = (() => {
  const r = rng(3);
  return Array.from({ length: 70 }, () => ({
    x: r() * W,
    y: r() * 300,
    s: 0.5 + r() * 1.2,
    o: 0.25 + r() * 0.6,
  }));
})();

const BIRDS: Pt[] = [
  [1170, 392],
  [1196, 378],
  [1222, 398],
  [1250, 384],
  [1452, 318],
  [1478, 330],
];

interface Palette {
  sun: Pt;
  disc: number;
  glow: [string, string, string];
  rim: string;
  cloudLit: string;
  cloudShade: string;
  bird: string;
  haze: string;
  far: string;
  mid: string;
  rockTop: string;
  rockFoot: string;
  snow: string;
  snowShade: string;
  gully: string;
  near: string;
  front: string;
}

const DAWN: Palette = {
  sun: [1310, 566],
  disc: 54,
  glow: ['#fff4d6', '#ffc58a', '#ff8f6b'],
  rim: '#ffd6a8',
  cloudLit: '#ffc9a0',
  cloudShade: '#7c5c93',
  bird: '#3a2a4d',
  haze: '#d6a3ad',
  far: '#a87e9f',
  mid: '#735d8d',
  rockTop: '#55497b',
  rockFoot: '#2e2853',
  snow: '#ffe8da',
  snowShade: '#b7a6d3',
  gully: '#231d43',
  near: '#252042',
  front: '#120f24',
};

const MORNING: Palette = {
  sun: [1330, 214],
  disc: 44,
  glow: ['#fffaea', '#ffe1a6', '#ffb37a'],
  rim: '#fff0cf',
  cloudLit: '#fff1dc',
  cloudShade: '#8ea3c9',
  bird: '#2c3557',
  haze: '#b9c4dd',
  far: '#8d9cc0',
  mid: '#6676a2',
  rockTop: '#4f5b8a',
  rockFoot: '#2b3260',
  snow: '#fbfbff',
  snowShade: '#aeb9dc',
  gully: '#20264b',
  near: '#1d2344',
  front: '#0e1126',
};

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

/** A ridge with its rim of light and its sunlit facets. */
function Ridge(props: {
  ys: number[];
  color: string;
  lit: string;
  sunX: number;
  depth: number;
  rim?: number;
}) {
  const { ys, color, lit, sunX, depth, rim = 1.6 } = props;
  return (
    <>
      <path d={fill(ys)} fill={color} />
      <path d={facets(ys, sunX, depth)} fill={`url(#${lit})`} opacity="0.38" />
      <path
        d={edge(ys)}
        fill="none"
        stroke={`url(#${lit})`}
        strokeWidth={rim}
        strokeLinejoin="round"
      />
    </>
  );
}

export function Landscape({ variant = 'dawn' }: { variant?: 'dawn' | 'morning' }) {
  const c = variant === 'morning' ? MORNING : DAWN;
  const [sx, sy] = c.sun;
  const lit = `lx-lit-${variant}`;
  const R = RIDGES;
  const ridge = { lit, sunX: sx };

  const snowAll = `M${SUMMIT.x - 70},${peakY + 74} L${SUMMIT.x - 34},${peakY + 34} L${SUMMIT.x - 14},${peakY + 16} L${SUMMIT.x},${peakY} L${SUMMIT.x + 22},${peakY + 20} L${SUMMIT.x + 44},${peakY + 40} L${SUMMIT.x + 78},${peakY + 80} L${SUMMIT.x + 52},${peakY + 66} L${SUMMIT.x + 34},${peakY + 90} L${SUMMIT.x + 14},${peakY + 62} L${SUMMIT.x - 6},${peakY + 84} L${SUMMIT.x - 26},${peakY + 58} L${SUMMIT.x - 46},${peakY + 80} Z`;
  /* The half of the snow that faces the sun. */
  const X = SUMMIT.x;
  const snowLit =
    sx < X
      ? `M${X - 70},${peakY + 74} L${X - 34},${peakY + 34} L${X - 14},${peakY + 16} L${X},${peakY} L${X + 2},${peakY + 40} L${X - 6},${peakY + 84} L${X - 26},${peakY + 58} L${X - 46},${peakY + 80} Z`
      : `M${X - 2},${peakY + 40} L${X},${peakY} L${X + 22},${peakY + 20} L${X + 44},${peakY + 40} L${X + 78},${peakY + 80} L${X + 52},${peakY + 66} L${X + 34},${peakY + 90} L${X + 14},${peakY + 62} Z`;

  return (
    <div className={`lx lx--${variant}`} aria-hidden="true">
      <div className="lx-sky" />

      {/* The light every ridge takes: warm near the sun, gone far from it. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id={lit} gradientUnits="userSpaceOnUse" cx={sx} cy={sy} r="1100">
            <stop offset="0" stopColor={c.rim} stopOpacity="1" />
            <stop offset="0.35" stopColor={c.rim} stopOpacity="0.55" />
            <stop offset="1" stopColor={c.rim} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`lx-glow-${variant}`}>
            <stop offset="0" stopColor={c.glow[0]} stopOpacity="1" />
            <stop offset="0.1" stopColor={c.glow[1]} stopOpacity="0.9" />
            <stop offset="0.32" stopColor={c.glow[2]} stopOpacity="0.32" />
            <stop offset="1" stopColor={c.glow[2]} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`lx-cloud-${variant}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.cloudShade} />
            <stop offset="1" stopColor={c.cloudLit} />
          </linearGradient>
          <linearGradient id={`lx-rock-${variant}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.25" stopColor={c.rockTop} />
            <stop offset="0.7" stopColor={c.rockFoot} />
          </linearGradient>
          <linearGradient id={`lx-ray-${variant}`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor={c.glow[1]} stopOpacity="0.5" />
            <stop offset="1" stopColor={c.glow[1]} stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {variant === 'dawn' && (
        <Layer name="stars" i={0}>
          {stars.map((s, k) => (
            <circle key={k} cx={s.x} cy={s.y} r={s.s} fill="#fff6e8" opacity={s.o} />
          ))}
        </Layer>
      )}

      <Layer name="clouds" i={0}>
        {clouds(variant === 'dawn' ? 17 : 23, 11, 150, 470).map((cl, k) => (
          <path key={k} d={cl.d} fill={`url(#lx-cloud-${variant})`} opacity={cl.o} />
        ))}
      </Layer>

      <Layer name="sun" i={1}>
        {/* Long, faint rays fanning up from behind the range. */}
        <g opacity={variant === 'dawn' ? 0.5 : 0.3}>
          {[-62, -40, -22, -8, 8, 24, 44, 66].map((a, k) => {
            const rad = ((a - 90) * Math.PI) / 180;
            const spread = 0.035 + (k % 3) * 0.015;
            const L = 1300;
            const x1 = sx + Math.cos(rad - spread) * L;
            const y1 = sy + Math.sin(rad - spread) * L;
            const x2 = sx + Math.cos(rad + spread) * L;
            const y2 = sy + Math.sin(rad + spread) * L;
            return (
              <path
                key={a}
                d={`M${sx},${sy} L${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)} Z`}
                fill={`url(#lx-ray-${variant})`}
                opacity="0.16"
              />
            );
          })}
        </g>
        <circle
          cx={sx}
          cy={sy}
          r={variant === 'dawn' ? 520 : 380}
          fill={`url(#lx-glow-${variant})`}
        />
        <circle cx={sx} cy={sy} r={c.disc} fill={c.glow[0]} />
      </Layer>

      <Layer name="birds" i={1}>
        <g fill="none" stroke={c.bird} strokeWidth="2" strokeLinecap="round">
          {BIRDS.map(([x, y], k) => {
            const s = 7 + (k % 3) * 2;
            return (
              <path
                key={k}
                d={`M${x - s},${y - s * 0.4} Q${x - s * 0.45},${y - s * 0.75} ${x},${y} Q${x + s * 0.45},${y - s * 0.75} ${x + s},${y - s * 0.4}`}
              />
            );
          })}
        </g>
      </Layer>

      <Layer name="haze" i={2}>
        <Ridge ys={R.haze} color={c.haze} depth={20} rim={1.2} {...ridge} />
      </Layer>

      <Layer name="far" i={2}>
        <Ridge ys={R.far} color={c.far} depth={34} {...ridge} />
      </Layer>
      <div className="lx-mist lx-mist-1" />

      <Layer name="mid" i={3}>
        <Ridge ys={R.mid} color={c.mid} depth={46} {...ridge} />
        <path
          d={gullies(31, R.mid, 1180, 1580, 14, 70)}
          fill="none"
          stroke={c.gully}
          strokeWidth="1.4"
          opacity="0.35"
        />
      </Layer>

      <Layer name="summit" i={4}>
        <path d={fill(R.summit)} fill={`url(#lx-rock-${variant})`} />
        <path d={facets(R.summit, sx, 70)} fill={`url(#${lit})`} opacity="0.34" />
        <path
          d={gullies(9, R.summit, SUMMIT.x - 190, SUMMIT.x + 200, 22, 170)}
          fill="none"
          stroke={c.gully}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.45"
        />
        {/* Snow on the peak, with its shaded side away from the sun. */}
        <path d={snowAll} fill={c.snowShade} />
        <path d={snowLit} fill={c.snow} />
        <path
          d={edge(R.summit)}
          fill="none"
          stroke={`url(#${lit})`}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path className="lx-road-glow" d={ROAD} pathLength={1000} />
        <path className="lx-road" d={ROAD} pathLength={1000} />
        {LAMPS.map((l, k) => (
          <g
            key={k}
            className="lx-lamp"
            style={{ '--at': l.at } as CSSProperties}
            transform={`translate(${f1(l.p[0])} ${f1(l.p[1])})`}
          >
            <circle r="14" fill="#ffd98a" opacity="0.25" />
            <circle r="4.5" fill="#fff3d0" />
          </g>
        ))}
        <g className="lx-flag" transform={`translate(${SUMMIT.x} ${f1(peakY + 2)})`}>
          <line x1="0" y1="0" x2="0" y2="-70" stroke="#fbeed2" strokeWidth="2.5" />
          <path d="M0,-70 C20,-66 36,-62 54,-60 C38,-54 20,-50 0,-46 Z" fill="#f4c35a" />
        </g>
      </Layer>
      <div className="lx-mist lx-mist-2" />

      <Layer name="near" i={5}>
        <Ridge ys={R.near} color={c.near} depth={24} rim={1.2} {...ridge} />
        <path d={forest(7, R.near, 18, 44)} fill={c.near} />
      </Layer>

      <Layer name="front" i={6}>
        <path d={fill(R.front)} fill={c.front} />
        <path d={forest(19, R.front, 9, 130)} fill={c.front} />
      </Layer>
    </div>
  );
}
