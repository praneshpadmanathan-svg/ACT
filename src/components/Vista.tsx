/* Small dawn paintings, drawn in code, for the inside of the app.

   The landing page opens on a mountain range at sunrise. The pages inside
   used to be flat panels on a dark ground, which made the app feel like a
   different product the moment you signed in. Each page head now carries a
   strip of the same world: a purple sky warming to pink and gold at the
   horizon, the sun, a few lit clouds and ridges fading into haze.

   Every scene is vector and seeded, so it is the same on every visit, weighs a
   couple of kilobytes and stays sharp on any screen. Nothing here moves on its
   own; the stylesheet adds a slow drift to the clouds and the sun's glow, and
   turns it off for reduced motion. */

import { useId, useMemo } from 'react';
import { cx } from '@/lib/utils';

export type VistaScene =
  'peaks' | 'lake' | 'dunes' | 'forest' | 'library' | 'tower' | 'summit' | 'night' | 'valley';

const W = 1200;
const H = 400;
const N = 96;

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

/** A ridge line by midpoint displacement, with optional named peaks. */
function ridge(
  seed: number,
  base: number,
  amp: number,
  rough: number,
  peaks: { x: number; h: number; w: number }[] = [],
) {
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
    for (const p of peaks) lift += p.h * Math.exp(-(((x - p.x) / p.w) ** 2));
    return y - lift;
  });
}

function toPath(ys: number[]) {
  const pts = ys.map((y, i) => `${((i / N) * W).toFixed(1)},${y.toFixed(1)}`);
  return `M0,${H} L${pts.join(' L')} L${W},${H} Z`;
}

function rimPath(ys: number[]) {
  return 'M' + ys.map((y, i) => `${((i / N) * W).toFixed(1)},${y.toFixed(1)}`).join(' L');
}

function pine(x: number, y: number, h: number) {
  const w = h * 0.34;
  return `M${x},${y - h} L${x + w * 0.55},${y - h * 0.55} L${x + w * 0.3},${y - h * 0.55} L${x + w},${y} L${x - w},${y} L${x - w * 0.3},${y - h * 0.55} L${x - w * 0.55},${y - h * 0.55} Z`;
}

interface Layout {
  seed: number;
  sunX: number;
  sunY: number;
  sunR: number;
  ridges: {
    base: number;
    amp: number;
    rough: number;
    peaks?: { x: number; h: number; w: number }[];
  }[];
  water?: number;
  pines?: number;
  stars?: number;
  dunes?: boolean;
  building?: 'library' | 'tower' | 'flag';
  moon?: boolean;
}

const LAYOUTS: Record<VistaScene, Layout> = {
  peaks: {
    seed: 11,
    sunX: 860,
    sunY: 250,
    sunR: 46,
    ridges: [
      { base: 250, amp: 90, rough: 0.55, peaks: [{ x: 700, h: 120, w: 120 }] },
      { base: 300, amp: 60, rough: 0.5, peaks: [{ x: 980, h: 70, w: 160 }] },
      { base: 345, amp: 30, rough: 0.5 },
    ],
    pines: 18,
    stars: 26,
  },
  lake: {
    seed: 23,
    sunX: 620,
    sunY: 262,
    sunR: 52,
    ridges: [
      { base: 250, amp: 50, rough: 0.5 },
      { base: 270, amp: 30, rough: 0.45 },
    ],
    water: 285,
    stars: 20,
  },
  dunes: {
    seed: 37,
    sunX: 300,
    sunY: 230,
    sunR: 64,
    ridges: [
      { base: 270, amp: 26, rough: 0.35 },
      { base: 310, amp: 30, rough: 0.3 },
      { base: 352, amp: 24, rough: 0.3 },
    ],
    dunes: true,
    stars: 14,
  },
  forest: {
    seed: 51,
    sunX: 960,
    sunY: 236,
    sunR: 40,
    ridges: [
      { base: 240, amp: 60, rough: 0.5 },
      { base: 290, amp: 40, rough: 0.5 },
      { base: 335, amp: 26, rough: 0.5 },
    ],
    pines: 46,
    stars: 18,
  },
  library: {
    seed: 64,
    sunX: 360,
    sunY: 246,
    sunR: 44,
    ridges: [
      { base: 245, amp: 60, rough: 0.5 },
      { base: 300, amp: 40, rough: 0.45, peaks: [{ x: 840, h: 46, w: 180 }] },
      { base: 350, amp: 20, rough: 0.5 },
    ],
    building: 'library',
    pines: 12,
    stars: 22,
  },
  tower: {
    seed: 78,
    sunX: 760,
    sunY: 240,
    sunR: 50,
    ridges: [
      { base: 250, amp: 70, rough: 0.55 },
      { base: 300, amp: 36, rough: 0.5, peaks: [{ x: 930, h: 60, w: 150 }] },
      { base: 348, amp: 20, rough: 0.5 },
    ],
    building: 'tower',
    pines: 14,
    stars: 20,
  },
  summit: {
    seed: 92,
    sunX: 980,
    sunY: 200,
    sunR: 44,
    ridges: [
      { base: 260, amp: 70, rough: 0.55, peaks: [{ x: 560, h: 170, w: 130 }] },
      { base: 310, amp: 40, rough: 0.5 },
      { base: 352, amp: 22, rough: 0.5 },
    ],
    building: 'flag',
    pines: 20,
    stars: 16,
  },
  night: {
    seed: 105,
    sunX: 880,
    sunY: 120,
    sunR: 30,
    ridges: [
      { base: 260, amp: 70, rough: 0.55 },
      { base: 305, amp: 40, rough: 0.5 },
      { base: 350, amp: 22, rough: 0.5 },
    ],
    pines: 26,
    stars: 70,
    moon: true,
  },
  valley: {
    seed: 117,
    sunX: 600,
    sunY: 272,
    sunR: 58,
    ridges: [
      {
        base: 240,
        amp: 60,
        rough: 0.5,
        peaks: [
          { x: 200, h: 90, w: 140 },
          { x: 1000, h: 90, w: 140 },
        ],
      },
      { base: 300, amp: 30, rough: 0.5 },
      { base: 352, amp: 18, rough: 0.5 },
    ],
    pines: 22,
    stars: 24,
  },
};

/* Far ridges are lit violet; near ones sink to the page's own ink. */
const RIDGE_FILL = [
  'oklch(46% 0.11 318)',
  'oklch(33% 0.09 302)',
  'oklch(23% 0.065 292)',
  'oklch(18% 0.05 288)',
];

export function Vista({
  scene,
  className,
  title,
}: {
  scene: VistaScene;
  className?: string;
  /** When the picture says something, say it. Otherwise it is decoration. */
  title?: string;
}) {
  const id = useId().replace(/:/g, '');
  const L = LAYOUTS[scene];

  const drawn = useMemo(() => {
    const r = rng(L.seed * 7 + 3);
    const ridges = L.ridges.map((g, i) =>
      ridge(L.seed + i * 13, g.base, g.amp, Math.min(g.rough, 0.42), g.peaks),
    );
    const stars = Array.from({ length: L.stars ?? 0 }, () => ({
      x: r() * W,
      y: r() * (L.sunY - 60),
      s: 0.6 + r() * 1.4,
      o: 0.3 + r() * 0.6,
    }));
    const clouds = Array.from({ length: 5 }, (_, i) => ({
      x: r() * W * 0.9,
      y: 60 + i * 34 + r() * 20,
      w: 160 + r() * 340,
    }));
    const front = ridges[ridges.length - 1] ?? [];
    /* Pines grow in a few stands, not a picket fence along the ridge. */
    const stands = [r() * W * 0.4, W * 0.35 + r() * W * 0.3, W * 0.65 + r() * W * 0.35];
    const pines = Array.from({ length: L.pines ?? 0 }, (_, i) => {
      const c = stands[i % stands.length] ?? W / 2;
      const x = c + (r() + r() + r() - 1.5) * 110;
      const yi = Math.max(0, Math.min(N, Math.round((x / W) * N)));
      return { x, y: (front[yi] ?? H) + 8 + r() * 46, h: 16 + r() * 30 };
    }).sort((a, b) => a.y - b.y);
    const birds = Array.from({ length: 3 }, () => ({
      x: 200 + r() * 800,
      y: 70 + r() * 80,
      s: 6 + r() * 5,
    }));
    return { ridges, stars, clouds, pines, birds };
  }, [L]);

  const farthest = drawn.ridges[0] ?? [];
  const water = L.water;
  const buildingAt = (x: number) => {
    const ys = drawn.ridges[1] ?? farthest;
    return ys[Math.round((x / W) * N)] ?? H;
  };

  return (
    <svg
      className={cx('vista', className)}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-scene={scene}
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={L.moon ? 'oklch(17% 0.06 285)' : 'oklch(22% 0.08 288)'} />
          <stop offset="0.42" stopColor={L.moon ? 'oklch(26% 0.09 300)' : 'oklch(36% 0.13 310)'} />
          <stop offset="0.66" stopColor={L.moon ? 'oklch(38% 0.12 330)' : 'oklch(58% 0.17 350)'} />
          <stop offset="0.86" stopColor={L.moon ? 'oklch(48% 0.12 20)' : 'oklch(76% 0.15 40)'} />
          <stop offset="1" stopColor={L.moon ? 'oklch(52% 0.1 45)' : 'oklch(88% 0.13 85)'} />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx={L.sunX / W} cy={L.sunY / H} r="0.55">
          <stop offset="0" stopColor="oklch(95% 0.12 90)" stopOpacity="0.85" />
          <stop offset="0.25" stopColor="oklch(82% 0.16 50)" stopOpacity="0.45" />
          <stop offset="1" stopColor="oklch(60% 0.18 350)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(62% 0.16 350)" />
          <stop offset="1" stopColor="oklch(24% 0.08 295)" />
        </linearGradient>
      </defs>

      <rect width={W} height={H} fill={`url(#${id}-sky)`} />

      {drawn.stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="oklch(97% 0.02 90)" opacity={s.o} />
      ))}

      <rect className="vista-glow" width={W} height={H} fill={`url(#${id}-glow)`} />

      {L.moon ? (
        <g>
          <circle cx={L.sunX} cy={L.sunY} r={L.sunR} fill="oklch(95% 0.05 90)" />
          <circle
            cx={L.sunX + L.sunR * 0.42}
            cy={L.sunY - L.sunR * 0.2}
            r={L.sunR * 0.9}
            fill="oklch(24% 0.08 296)"
          />
        </g>
      ) : (
        <circle cx={L.sunX} cy={L.sunY} r={L.sunR} fill="oklch(94% 0.12 92)" />
      )}

      <g className="vista-clouds">
        {drawn.clouds.map((c, i) => (
          <rect
            key={i}
            x={c.x}
            y={c.y}
            width={c.w}
            height={7 + (i % 3) * 3}
            rx={6}
            fill={i % 2 ? 'oklch(80% 0.11 20)' : 'oklch(72% 0.13 345)'}
            opacity={0.5}
          />
        ))}
      </g>

      {drawn.birds.map((b, i) => (
        <path
          key={i}
          d={`M${b.x - b.s},${b.y} q${b.s / 2},${-b.s / 2} ${b.s},0 q${b.s / 2},${-b.s / 2} ${b.s},0`}
          fill="none"
          stroke="oklch(25% 0.06 300)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      ))}

      {water !== undefined && (
        <g>
          <rect x="0" y={water} width={W} height={H - water} fill={`url(#${id}-water)`} />
          <ellipse
            cx={L.sunX}
            cy={water + 10}
            rx={L.sunR * 1.6}
            ry={6}
            fill="oklch(94% 0.12 92)"
            opacity="0.7"
          />
          {[22, 40, 62, 88].map((dy, i) => (
            <rect
              key={dy}
              x={L.sunX - L.sunR * (1.2 - i * 0.22)}
              y={water + dy}
              width={L.sunR * (2.4 - i * 0.44)}
              height={3}
              rx={1.5}
              fill="oklch(90% 0.12 80)"
              opacity={0.5 - i * 0.1}
            />
          ))}
        </g>
      )}

      {drawn.ridges.map((ys, i) => {
        const fill = RIDGE_FILL[Math.min(i + (4 - drawn.ridges.length), RIDGE_FILL.length - 1)];
        return (
          <g key={i}>
            <path d={toPath(ys)} fill={fill} />
            <path
              d={rimPath(ys)}
              fill="none"
              stroke="oklch(86% 0.12 60)"
              strokeOpacity={0.55 - i * 0.15}
              strokeWidth={1.4}
            />
          </g>
        );
      })}

      {L.dunes &&
        [0, 1, 2].map((i) => (
          <path
            key={i}
            d={`M${-50 + i * 320},${H} Q${180 + i * 380},${300 - i * 10} ${520 + i * 330},${H} Z`}
            fill="oklch(52% 0.13 40)"
            opacity={0.35}
          />
        ))}

      {L.building === 'library' && (
        <g
          fill="oklch(18% 0.05 288)"
          transform={`translate(860 ${buildingAt(860) + 4}) scale(0.72)`}
        >
          <rect x="-70" y="-58" width="140" height="58" />
          <path d="M-82,-58 L0,-100 L82,-58 Z" />
          <rect x="-12" y="-130" width="24" height="40" />
          <path d="M-18,-130 L0,-150 L18,-130 Z" />
          {[-48, -24, 24, 48].map((x) => (
            <rect
              key={x}
              x={x - 5}
              y="-44"
              width="10"
              height="22"
              rx="5"
              fill="oklch(86% 0.13 80)"
            />
          ))}
          <rect x="-9" y="-30" width="18" height="30" rx="9" fill="oklch(86% 0.13 80)" />
        </g>
      )}
      {L.building === 'tower' && (
        <g
          fill="oklch(18% 0.05 288)"
          transform={`translate(930 ${buildingAt(930) + 6}) scale(0.8)`}
        >
          <rect x="-22" y="-150" width="44" height="150" />
          <path d="M-32,-150 L0,-196 L32,-150 Z" />
          <circle cx="0" cy="-118" r="15" fill="oklch(88% 0.13 85)" />
          <path
            d="M0,-118 L0,-128 M0,-118 L8,-114"
            stroke="oklch(18% 0.05 288)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect x="-6" y="-60" width="12" height="20" rx="6" fill="oklch(86% 0.13 80)" />
        </g>
      )}
      {L.building === 'flag' && (
        <g transform={`translate(560 ${(farthest[Math.round((560 / W) * N)] ?? 200) + 2})`}>
          <path d="M0,0 L0,-44" stroke="oklch(95% 0.03 90)" strokeWidth="2.4" />
          <path d="M0,-44 L30,-36 L0,-28 Z" fill="oklch(72% 0.17 350)" />
        </g>
      )}

      <g fill="oklch(14% 0.04 288)">
        {drawn.pines.map((p, i) => (
          <path key={i} d={pine(p.x, p.y, p.h)} />
        ))}
      </g>
    </svg>
  );
}
