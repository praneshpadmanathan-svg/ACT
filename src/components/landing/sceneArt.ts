/* The landing scene's landscape, drawn by code.

   Every ridge, tree, house and star in the opening scene is generated here,
   once, at module load, from fixed seeds. That gives three things a painted
   bitmap could not:

     - it is vector, so it is as sharp on a 4K monitor as on a phone, and it
       ships as a few kilobytes of maths rather than megabytes of image;
     - it is wide: the camera pans across a world about three screens long as
       you scroll, and a bitmap that wide would be enormous;
     - it is the same on every load, because the noise is seeded.

   Coordinates are in "world units". The world is H units tall and every
   layer is anchored to the bottom of the stage, so the units scale with the
   stage height (see RoadScene.tsx). A layer at depth d moves d times as far
   as the road when the camera pans, which is the whole parallax effect. */

export const H = 900;
/** How far the road runs, in world units. */
export const WORLD_W = 3000;

/** How wide a layer at depth `d` must be to cover the widest stage while the
 *  camera pans the full road. Generous on purpose: paths are cheap. */
export const layerWidth = (d: number) => Math.round(3000 + (WORLD_W + 200) * d);

/* ------------------------------------------------------------------ noise */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 1D value noise in [0, 1], cosine-interpolated between seeded lattice points. */
function valueNoise(seed: number, spacing: number) {
  const rnd = mulberry32(seed);
  const vals: number[] = [];
  return (x: number) => {
    const i = Math.floor(x / spacing);
    const t = x / spacing - i;
    while (vals.length <= i + 1) vals.push(rnd());
    const a = vals[i]!;
    const b = vals[i + 1]!;
    const u = (1 - Math.cos(t * Math.PI)) / 2;
    return a + (b - a) * u;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/* ----------------------------------------------------------------- ridges */

export interface Ridge {
  /** Closed silhouette, filled. */
  fill: string;
  /** The top edge alone, for a thin line of sunlight along the crest. */
  rim: string;
  /** Lit faces: a facet down the sun side of each peak. */
  facets: string;
  /** Height of the crest at x, for placing trees and houses on it. */
  yAt: (x: number) => number;
}

interface RidgeSpec {
  width: number;
  base: number;
  amp: number;
  seed: number;
  spacing: number;
  /** 0 = rolling hills, 1 = sharp peaks. */
  sharp: number;
  step?: number;
}

export function ridge({ width, base, amp, seed, spacing, sharp, step = 6 }: RidgeSpec): Ridge {
  const n1 = valueNoise(seed, spacing);
  const n2 = valueNoise(seed + 11, spacing / 2.3);
  const n3 = valueNoise(seed + 23, spacing / 5.7);
  const ridged = (v: number) => 1 - Math.abs(2 * v - 1);
  const height = (x: number) => {
    const soft = 0.6 * n1(x) + 0.28 * n2(x) + 0.12 * n3(x);
    const hard = 0.55 * ridged(n1(x)) + 0.3 * ridged(n2(x)) + 0.15 * n3(x);
    const v = soft * (1 - sharp) + Math.pow(hard, 1.5) * sharp;
    return base - amp * v;
  };

  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = 0; x <= width + step; x += step) {
    xs.push(x);
    ys.push(height(x));
  }

  let rim = `M0 ${r1(ys[0]!)}`;
  for (let i = 1; i < xs.length; i++) rim += `L${xs[i]!} ${r1(ys[i]!)}`;
  const fill = `${rim}L${xs[xs.length - 1]} ${H}L0 ${H}Z`;

  /* Facets. Light comes from the right, so the lit face of each peak runs from
     its summit down to the next valley on the right. The facet's lower edge is
     a straight line from just under that valley back to below the summit: the
     crisp, flat shading of a cut-paper landscape rather than a gradient. */
  let facets = '';
  if (sharp > 0.3) {
    const peaks: number[] = [];
    for (let i = 2; i < ys.length - 2; i++) {
      if (
        ys[i]! < ys[i - 1]! &&
        ys[i]! <= ys[i + 1]! &&
        ys[i]! < ys[i - 2]! &&
        ys[i]! <= ys[i + 2]!
      ) {
        peaks.push(i);
      }
    }
    for (const p of peaks) {
      let v = p + 1;
      while (v < ys.length - 1 && ys[v + 1]! >= ys[v]!) v++;
      const drop = ys[v]! - ys[p]!;
      if (drop < amp * 0.12) continue;
      let d = `M${xs[p]!} ${r1(ys[p]!)}`;
      for (let i = p + 1; i <= v; i++) d += `L${xs[i]!} ${r1(ys[i]!)}`;
      const inset = (xs[v]! - xs[p]!) * 0.22;
      d += `L${r1(xs[p]! + inset)} ${r1(ys[p]! + drop * 1.7)}Z`;
      facets += d;
    }
  }

  const yAt = (x: number) => {
    const i = Math.max(0, Math.min(ys.length - 2, Math.floor(x / step)));
    const t = (x - xs[i]!) / step;
    return ys[i]! + (ys[i + 1]! - ys[i]!) * t;
  };

  return { fill, rim, facets, yAt };
}

/* ------------------------------------------------------------------ trees */

/** One pine: three tiers and a stub of trunk, base centred on (x, y). */
function pine(x: number, y: number, h: number) {
  const w = h * 0.36;
  const t = (k: number) => r1(y - h * k);
  return (
    `M${r1(x)} ${t(1)}` +
    `L${r1(x + w * 0.55)} ${t(0.62)}L${r1(x + w * 0.3)} ${t(0.62)}` +
    `L${r1(x + w * 0.8)} ${t(0.3)}L${r1(x + w * 0.45)} ${t(0.3)}` +
    `L${r1(x + w)} ${t(0.08)}L${r1(x + w * 0.12)} ${t(0.08)}L${r1(x + w * 0.12)} ${r1(y + 4)}` +
    `L${r1(x - w * 0.12)} ${r1(y + 4)}L${r1(x - w * 0.12)} ${t(0.08)}L${r1(x - w)} ${t(0.08)}` +
    `L${r1(x - w * 0.45)} ${t(0.3)}L${r1(x - w * 0.8)} ${t(0.3)}` +
    `L${r1(x - w * 0.3)} ${t(0.62)}L${r1(x - w * 0.55)} ${t(0.62)}Z`
  );
}

/** A broadleaf: a lumpy crown on a trunk. */
function broadleaf(x: number, y: number, h: number, rnd: () => number) {
  const r = h * 0.32;
  const cy = y - h + r;
  let d = `M${r1(x - h * 0.05)} ${r1(y + 4)}L${r1(x - h * 0.04)} ${r1(cy)}L${r1(x + h * 0.04)} ${r1(cy)}L${r1(x + h * 0.05)} ${r1(y + 4)}Z`;
  for (let k = 0; k < 4; k++) {
    const ox = (rnd() - 0.5) * r * 1.3;
    const oy = (rnd() - 0.5) * r * 0.9;
    const rr = r * (0.6 + rnd() * 0.45);
    d += `M${r1(x + ox - rr)} ${r1(cy + oy)}a${r1(rr)} ${r1(rr)} 0 1 0 ${r1(rr * 2)} 0a${r1(rr)} ${r1(rr)} 0 1 0 ${r1(-rr * 2)} 0Z`;
  }
  return d;
}

interface ForestSpec {
  width: number;
  on: Ridge;
  seed: number;
  minGap: number;
  maxGap: number;
  minH: number;
  maxH: number;
  /** Fraction of trees that are broadleaf rather than pine. */
  broad?: number;
  /** How far below the crest a tree's base may sit. */
  sink?: number;
  /** Clearings: [from, to] ranges with no trees. */
  clear?: Array<[number, number]>;
}

export function forest({
  width,
  on,
  seed,
  minGap,
  maxGap,
  minH,
  maxH,
  broad = 0,
  sink = 6,
  clear = [],
}: ForestSpec) {
  const rnd = mulberry32(seed);
  let d = '';
  for (let x = rnd() * maxGap; x < width; x += minGap + rnd() * (maxGap - minGap)) {
    if (clear.some(([a, b]) => x > a && x < b)) continue;
    const y = on.yAt(x) + rnd() * sink;
    const h = minH + rnd() * (maxH - minH);
    d += rnd() < broad ? broadleaf(x, y, h, rnd) : pine(x, y, h);
  }
  return d;
}

/* ---------------------------------------------------------------- village */

/** Houses with pitched roofs and a clock tower, plus a separate path of their
 *  windows so the lamps can come on as the light goes. */
export function village(on: Ridge, from: number, to: number, seed: number) {
  const rnd = mulberry32(seed);
  let houses = '';
  let windows = '';
  const towerAt = from + (to - from) * 0.55;
  for (let x = from; x < to; x += 26 + rnd() * 22) {
    const y = on.yAt(x) + 6;
    const isTower = Math.abs(x - towerAt) < 22;
    const w = isTower ? 18 : 22 + rnd() * 16;
    const h = isTower ? 64 : 16 + rnd() * 12;
    const roof = isTower ? 22 : 10 + rnd() * 6;
    houses += `M${r1(x)} ${r1(y)}L${r1(x)} ${r1(y - h)}L${r1(x + w / 2)} ${r1(y - h - roof)}L${r1(x + w)} ${r1(y - h)}L${r1(x + w)} ${r1(y)}Z`;
    if (isTower) {
      windows += `M${r1(x + w / 2)} ${r1(y - h + 10)}m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z`;
    }
    const rows = isTower ? 2 : 1;
    for (let rr = 0; rr < rows; rr++) {
      const wy = y - h * (isTower ? 0.35 + rr * 0.25 : 0.62);
      if (rnd() < 0.75) windows += `M${r1(x + w * 0.22)} ${r1(wy)}h4v5h-4Z`;
      if (!isTower && rnd() < 0.55) windows += `M${r1(x + w * 0.62)} ${r1(wy)}h4v5h-4Z`;
    }
  }
  return { houses, windows };
}

/* ------------------------------------------------------------------ stars */

export function stars(width: number, seed: number, count: number) {
  const rnd = mulberry32(seed);
  const small: string[] = [];
  const bright: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const x = rnd() * width;
    /* Weighted toward the top of the sky. */
    const y = Math.pow(rnd(), 1.6) * H * 0.55;
    const r = 0.6 + rnd() * 1.1;
    small.push(
      `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(r * 2)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-r * 2)} 0Z`,
    );
    if (i % 14 === 0) bright.push({ x: r1(x), y: r1(y) });
  }
  return { d: small.join(''), bright };
}

/* ------------------------------------------------------------------- road */

/** The road, through a smooth Catmull-Rom curve. It starts off the left edge
 *  and runs past the right end of the world so the camera never sees a cut. */
const ROAD_POINTS: Array<[number, number]> = [
  [-80, 812],
  [180, 790],
  [430, 812],
  [700, 760],
  [980, 784],
  [1260, 742],
  [1540, 770],
  [1820, 728],
  [2100, 752],
  [2380, 716],
  [2660, 738],
  [2940, 706],
  [3200, 716],
];

function catmull(points: Array<[number, number]>) {
  let d = `M${points[0]![0]} ${points[0]![1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${r1(c1x)} ${r1(c1y)} ${r1(c2x)} ${r1(c2y)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export const ROAD_D = catmull(ROAD_POINTS);

/** The ground the road runs on: everything below a line a little above it. */
export const GROUND_D = (() => {
  const lifted = ROAD_POINTS.map(([x, y], i) => [x, y - 34 - (i % 2 ? 10 : 0)] as [number, number]);
  return `${catmull(lifted)}L3200 ${H + 40}L-80 ${H + 40}Z`;
})();

/** Grass along the road's upper verge, drawn as short blades. */
export const VERGE_D = (() => {
  const rnd = mulberry32(77);
  const lifted = ROAD_POINTS.map(([x, y]) => [x, y - 30] as [number, number]);
  const yAt = (x: number) => {
    for (let i = 0; i < lifted.length - 1; i++) {
      const [x0, y0] = lifted[i]!;
      const [x1, y1] = lifted[i + 1]!;
      if (x >= x0 && x <= x1) {
        const t = (x - x0) / (x1 - x0);
        const u = (1 - Math.cos(t * Math.PI)) / 2;
        return y0 + (y1 - y0) * u;
      }
    }
    return lifted[lifted.length - 1]![1];
  };
  let d = '';
  for (let x = -60; x < 3180; x += 5 + rnd() * 9) {
    const y = yAt(x) - 4;
    const h = 6 + rnd() * 12;
    const lean = (rnd() - 0.5) * 8;
    d += `M${r1(x - 1.6)} ${r1(y + 2)}L${r1(x + lean)} ${r1(y - h)}L${r1(x + 1.6)} ${r1(y + 2)}Z`;
  }
  return d;
})();

/* -------------------------------------------------------- the whole scene

   Built once. Depths and colours are paired with the layer list in
   RoadScene.tsx; the numbers are tuned by eye against the dusk sky. */

const FAR_W = layerWidth(0.16);
const RANGE_W = layerWidth(0.3);
const HILLS_W = layerWidth(0.5);
const WOOD_W = layerWidth(0.72);
const FRONT_W = layerWidth(1.32);

const far = ridge({ width: FAR_W, base: 540, amp: 250, seed: 3, spacing: 340, sharp: 0.95 });
const range = ridge({ width: RANGE_W, base: 600, amp: 170, seed: 17, spacing: 240, sharp: 0.8 });
const hills = ridge({ width: HILLS_W, base: 660, amp: 90, seed: 29, spacing: 320, sharp: 0.15 });
const wood = ridge({ width: WOOD_W, base: 730, amp: 70, seed: 41, spacing: 260, sharp: 0.1 });
const front = ridge({ width: FRONT_W, base: 905, amp: 40, seed: 53, spacing: 180, sharp: 0 });

const town = village(hills, HILLS_W * 0.36, HILLS_W * 0.36 + 300, 5);
const town2 = village(hills, HILLS_W * 0.12, HILLS_W * 0.12 + 140, 9);

export const SCENE = {
  far: { w: FAR_W, ridge: far },
  range: {
    w: RANGE_W,
    ridge: range,
    trees: forest({
      width: RANGE_W,
      on: range,
      seed: 7,
      minGap: 30,
      maxGap: 140,
      minH: 10,
      maxH: 18,
      sink: 30,
    }),
  },
  hills: {
    w: HILLS_W,
    ridge: hills,
    trees: forest({
      width: HILLS_W,
      on: hills,
      seed: 13,
      minGap: 9,
      maxGap: 46,
      minH: 18,
      maxH: 34,
      broad: 0.25,
      clear: [
        [HILLS_W * 0.36 - 20, HILLS_W * 0.36 + 320],
        [HILLS_W * 0.12 - 20, HILLS_W * 0.12 + 160],
      ],
    }),
    houses: town.houses + town2.houses,
    windows: town.windows + town2.windows,
  },
  wood: {
    w: WOOD_W,
    ridge: wood,
    trees: forest({
      width: WOOD_W,
      on: wood,
      seed: 19,
      minGap: 7,
      maxGap: 26,
      minH: 34,
      maxH: 62,
      broad: 0.3,
    }),
  },
  front: {
    w: FRONT_W,
    ridge: front,
    trees: forest({
      width: FRONT_W,
      on: front,
      seed: 31,
      minGap: 520,
      maxGap: 980,
      minH: 240,
      maxH: 330,
      broad: 0.15,
      sink: 0,
    }),
  },
  stars: stars(3200, 101, 190),
};
