/* The landing scene's landscape, drawn by code as pixel art.

   Every ridge, tree, house, star and cloud in the opening scene is generated
   here, once, at module load, from fixed seeds, on a grid of square "art
   pixels" PX world units wide. Each art pixel is drawn as a vector square, so
   the blocky look stays perfectly sharp at any size: the same scene is crisp
   on a phone and on a 4K monitor, where a bitmap this wide would either blur
   or weigh megabytes. It is also the same on every load, because the noise is
   seeded.

   Coordinates are in "world units". The world is H units tall (180 art pixels)
   and every layer is anchored to the bottom of the stage, so the units scale
   with the stage height (see RoadScene.tsx). A layer at depth d moves d times
   as far as the road when the camera pans, which is the whole parallax
   effect. Paths are built from horizontal and vertical runs only, and the
   SVGs render with `shape-rendering: crispEdges`. */

export const H = 900;
/** How far the road runs, in world units. */
export const WORLD_W = 3000;
/** One art pixel, in world units. */
export const PX = 5;

/** How wide a layer at depth `d` must be to cover the widest stage while the
 *  camera pans the full road. Generous on purpose: paths are cheap. */
export const layerWidth = (d: number) => Math.round(3000 + (WORLD_W + 200) * d);

/** Snap to the art-pixel grid. */
export const snap = (v: number) => Math.round(v / PX) * PX;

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

/** A rectangle on the grid, as a path fragment. */
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;

const RECT_RE = /M(-?[\d.]+) (-?[\d.]+)h(-?[\d.]+)v(-?[\d.]+)h-?[\d.]+Z/g;
const RECTS_ONLY = /^(?:M-?[\d.]+ -?[\d.]+h-?[\d.]+v-?[\d.]+h-?[\d.]+Z)*$/;

/** Fewer, bigger rectangles for the same pixels: runs that touch side by
 *  side on one row join, then equal runs stacked in a column join. A layer
 *  is rasterised again in tiles as the camera pans, so this keeps panning
 *  cheap. Only for paths made of rect() calls; anything else is returned as
 *  it is. */
export function mergeRects(d: string): string {
  if (!d || !RECTS_ONLY.test(d)) return d;
  const rs: Array<[number, number, number, number]> = [];
  for (const m of d.matchAll(RECT_RE)) rs.push([+m[1]!, +m[2]!, +m[3]!, +m[4]!]);
  /* Side by side on a row. */
  rs.sort((a, b) => a[1] - b[1] || a[3] - b[3] || a[0] - b[0]);
  const rows: Array<[number, number, number, number]> = [];
  for (const r of rs) {
    const last = rows[rows.length - 1];
    if (last && last[1] === r[1] && last[3] === r[3] && r[0] <= last[0] + last[2]) {
      last[2] = Math.max(last[2], r[0] + r[2] - last[0]);
    } else rows.push([...r]);
  }
  /* Stacked in a column. */
  rows.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
  const out: Array<[number, number, number, number]> = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last[0] === r[0] && last[2] === r[2] && r[1] <= last[1] + last[3]) {
      last[3] = Math.max(last[3], r[1] + r[3] - last[1]);
    } else out.push([...r]);
  }
  return out.map(([x, y, w, h]) => rect(x, y, w, h)).join('');
}

/** mergeRects over every path string in a nested art object. */
function mergeAll<T>(o: T): T {
  if (typeof o === 'string') return mergeRects(o) as T;
  if (Array.isArray(o)) return o.map(mergeAll) as T;
  if (o && typeof o === 'object') {
    return Object.fromEntries(
      Object.entries(o).map(([k, v]) => [k, typeof v === 'function' ? v : mergeAll(v)]),
    ) as T;
  }
  return o;
}

/** Rows of art pixels from a little picture: one string per row, any
 *  character in `on` is a filled pixel. Runs merge into one rectangle. */
export function sprite(rows: string[], on: string, x0 = 0, y0 = 0, size = PX) {
  let d = '';
  rows.forEach((row, r) => {
    let run = -1;
    for (let c = 0; c <= row.length; c++) {
      const filled = c < row.length && on.includes(row[c]!);
      if (filled && run < 0) run = c;
      if (!filled && run >= 0) {
        d += rect(x0 + run * size, y0 + r * size, (c - run) * size, size);
        run = -1;
      }
    }
  });
  return d;
}

/* ----------------------------------------------------------------- ridges */

export interface Ridge {
  /** Closed silhouette, filled. */
  fill: string;
  /** The top art pixel of every column: a line of sunlight along the crest. */
  rim: string;
  /** Lit faces: stepped shading down the sun side of each peak. */
  facets: string;
  /** Height of the crest at x (snapped to the grid). */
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
}

export function ridge({ width, base, amp, seed, spacing, sharp }: RidgeSpec): Ridge {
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

  const cols = Math.ceil(width / PX) + 1;
  const ys: number[] = [];
  for (let i = 0; i < cols; i++) ys.push(snap(height(i * PX + PX / 2)));

  let top = `M0 ${ys[0]!}H${PX}`;
  for (let i = 1; i < cols; i++) top += `V${ys[i]!}H${(i + 1) * PX}`;
  const fill = `${top}V${H + PX}H0Z`;

  let rim = '';
  for (let i = 0; i < cols; i++) rim += rect(i * PX, ys[i]!, PX, PX);

  /* Light comes from the right, so the lit face of each peak runs from its
     summit down to the next valley on its right. Each column of that face is
     shaded a little way down from the crest, deeper near the summit: a
     stepped, flat-lit face, the way a pixel artist would block it in. */
  let facets = '';
  if (sharp > 0.3) {
    for (let p = 2; p < cols - 2; p++) {
      const y = ys[p]!;
      if (!(y < ys[p - 1]! && y <= ys[p + 1]! && y < ys[p - 2]! && y <= ys[p + 2]!)) continue;
      let v = p + 1;
      while (v < cols - 1 && ys[v + 1]! >= ys[v]!) v++;
      const drop = ys[v]! - y;
      if (drop < amp * 0.12) continue;
      for (let i = p; i <= v; i++) {
        const along = (i - p) / Math.max(1, v - p);
        const depth = snap((drop * 0.9 + PX * 4) * (1 - along * 0.85));
        if (depth > 0) facets += rect(i * PX, ys[i]! + PX, PX, depth);
      }
    }
  }

  const yAt = (x: number) => ys[Math.max(0, Math.min(cols - 1, Math.floor(x / PX)))]!;

  return { fill, rim, facets, yAt };
}

/* ------------------------------------------------------------------ trees */

/** One pine: three widening tiers and a trunk, base centred on column x. */
function pine(x: number, y: number, h: number) {
  const rows = Math.max(5, Math.round(h / PX));
  const trunk = rows > 8 ? 2 : 1;
  const canopy = rows - trunk;
  const tier = Math.max(2, Math.floor(canopy / 3));
  const cx = snap(x);
  const top = snap(y) - rows * PX;
  let d = '';
  for (let r = 0; r < canopy; r++) {
    const t = Math.min(2, Math.floor(r / tier));
    const half = t + Math.floor(((r % tier) + 1) / 2) + (r >= canopy - 1 ? 1 : 0);
    d += rect(cx - half * PX, top + r * PX, (half * 2 + 1) * PX, PX);
  }
  d += rect(cx, top + canopy * PX, PX, (trunk + 1) * PX);
  return d;
}

/** A broadleaf: a round, slightly lumpy crown on a trunk. */
function broadleaf(x: number, y: number, h: number, rnd: () => number) {
  const R = Math.max(2, Math.round((h * 0.32) / PX));
  const cx = snap(x);
  const base = snap(y);
  const cy = base - Math.round(h / PX) * PX + R * PX;
  let d = rect(cx, cy, PX, base - cy + PX);
  const lump = rnd() < 0.5 ? 1 : 0;
  for (let dy = -R; dy <= R; dy++) {
    const half = Math.round(Math.sqrt(R * R - dy * dy + R * 0.6)) + (dy < 0 ? 0 : lump);
    d += rect(cx - half * PX, cy + dy * PX, (half * 2 + 1) * PX, PX);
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
    const y = on.yAt(x) + PX + rnd() * sink;
    const h = minH + rnd() * (maxH - minH);
    d += rnd() < broad ? broadleaf(x, y, h, rnd) : pine(x, y, h);
  }
  return d;
}

/* ---------------------------------------------------------------- village */

/** Houses with stepped gable roofs and a clock tower, plus a separate path of
 *  their windows so the lamps can come on as the light goes. */
export function village(on: Ridge, from: number, to: number, seed: number) {
  const rnd = mulberry32(seed);
  let houses = '';
  let windows = '';
  const towerAt = from + (to - from) * 0.55;
  for (let x = from; x < to; x += 30 + rnd() * 20) {
    const isTower = Math.abs(x - towerAt) < 24;
    const left = snap(x);
    const base = on.yAt(x + 10) + PX * 2;
    const cols = isTower ? 3 : 5 + Math.floor(rnd() * 3) * 2;
    const rows = isTower ? 13 : 3 + Math.floor(rnd() * 3);
    const top = base - rows * PX;
    houses += rect(left, top, cols * PX, rows * PX);
    /* The gable: each row up one pixel narrower on both sides. */
    const roofRows = Math.ceil(cols / 2);
    for (let r = 1; r <= roofRows; r++) {
      const inset = r - 1;
      const w = cols - inset * 2;
      if (w <= 0) break;
      houses += rect(left + inset * PX, top - r * PX, w * PX, PX);
    }
    if (isTower) {
      windows += rect(left + PX, top + PX * 2, PX, PX * 2);
      windows += rect(left + PX, top + PX * 7, PX, PX);
    } else {
      const wy = top + PX * Math.max(1, rows - 2);
      if (rnd() < 0.8) windows += rect(left + PX, wy, PX, PX);
      if (rnd() < 0.6) windows += rect(left + (cols - 2) * PX, wy, PX, PX);
    }
  }
  return { houses, windows };
}

/* ------------------------------------------------------------------ stars */

export function stars(width: number, seed: number, count: number) {
  const rnd = mulberry32(seed);
  let d = '';
  const bright: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const x = snap(rnd() * width);
    /* Weighted toward the top of the sky. */
    const y = snap(Math.pow(rnd(), 1.6) * H * 0.55);
    const s = rnd() < 0.2 ? PX : PX * 0.6;
    d += rect(x, y, s, s);
    if (i % 14 === 0) bright.push({ x, y });
  }
  return { d, bright };
}

/* ----------------------------------------------------------------- clouds */

/** A flat-bottomed pixel cumulus, `w` pixels wide: a lit underside and a
 *  shadowed top, returned as two paths on a (w x 6)-pixel box. */
export function cloud(w: number, seed: number) {
  const rnd = mulberry32(seed);
  const rows: string[] = [];
  const humps = [0.25 + rnd() * 0.15, 0.55 + rnd() * 0.15];
  for (let r = 0; r < 6; r++) {
    let row = '';
    for (let c = 0; c < w; c++) {
      const u = c / w;
      const lift = Math.max(
        ...humps.map((hx, k) => (k ? 4 : 5) - Math.abs(u - hx) * w * (k ? 0.55 : 0.4)),
      );
      const edge = Math.min(c, w - 1 - c);
      const height = Math.min(6, Math.max(edge > 1 ? 2 : 1, Math.round(lift)));
      row += 5 - r < height ? (r >= 4 ? 'L' : 'S') : '.';
    }
    rows.push(row);
  }
  return {
    w: w * PX,
    h: 6 * PX,
    shade: sprite(rows, 'S'),
    lit: sprite(rows, 'L'),
  };
}

/* ------------------------------------------------------------ sun and moon */

/** A pixel disc, `r` pixels in radius, in horizontal bands so it can be
 *  coloured hottest at the bottom. Returns one path per band. */
export function disc(r: number, bands: number) {
  const out: string[] = Array.from({ length: bands }, () => '');
  const size = r * 2;
  for (let row = 0; row < size; row++) {
    const dy = row - r + 0.5;
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const c0 = Math.round(r - half);
    const c1 = Math.round(r + half);
    if (c1 <= c0) continue;
    const band = Math.min(bands - 1, Math.floor((row / size) * bands));
    out[band] += rect(c0 * PX, row * PX, (c1 - c0) * PX, PX);
  }
  return { size: size * PX, bands: out };
}

/** A crescent: a disc with a disc bitten out of its upper left. */
export function crescent(r: number) {
  const rows: string[] = [];
  for (let row = 0; row < r * 2; row++) {
    let s = '';
    for (let c = 0; c < r * 2; c++) {
      const x = c - r + 0.5;
      const y = row - r + 0.5;
      const inMoon = x * x + y * y <= r * r;
      const bx = x + r * 0.55;
      const by = y + r * 0.3;
      const inBite = bx * bx + by * by <= r * r * 0.85;
      s += inMoon && !inBite ? 'M' : '.';
    }
    rows.push(s);
  }
  return { size: r * 2 * PX, d: sprite(rows, 'M') };
}

/* ------------------------------------------------------------------- road */

/** The road's line, through a smooth Catmull-Rom curve. It starts off the
 *  left edge and runs past the right end of the world so the camera never
 *  sees a cut. The traveller walks this curve; what is drawn is the same
 *  curve stepped onto the pixel grid. */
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

type Seg = [number, number, number, number, number, number, number, number];

function segments(points: Array<[number, number]>): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    out.push([
      p1[0],
      p1[1],
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    ]);
  }
  return out;
}

const SEGS = segments(ROAD_POINTS);

export const ROAD_D =
  `M${ROAD_POINTS[0]![0]} ${ROAD_POINTS[0]![1]}` +
  SEGS.map((s) => `C${s[2]} ${s[3]} ${s[4]} ${s[5]} ${s[6]} ${s[7]}`).join('');

/** The road's height at x, read off the curve. */
const roadY = (() => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of SEGS) {
    for (let k = 0; k < 64; k++) {
      const t = k / 64;
      const u = 1 - t;
      xs.push(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3);
      ys.push(u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3);
    }
  }
  return (x: number) => {
    let i = 1;
    while (i < xs.length - 1 && xs[i]! < x) i++;
    const xa = xs[i - 1]!;
    const xb = xs[i]!;
    const k = xb === xa ? 0 : Math.min(1, Math.max(0, (x - xa) / (xb - xa)));
    return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * k;
  };
})();

const ROAD_FROM = -80;
const ROAD_TO = 3200;

/** A band following the road, `above` and `below` world units from its line,
 *  stepped onto the grid. */
function band(above: number, below: number) {
  let top = '';
  let bottom = '';
  for (let x = ROAD_FROM; x < ROAD_TO; x += PX) {
    const y = roadY(x + PX / 2);
    const t = snap(y - above);
    const b = snap(y + below);
    top += top ? `V${t}H${x + PX}` : `M${x} ${t}H${x + PX}`;
    bottom = `V${b}H${x}` + bottom;
  }
  return `${top}${bottom}Z`;
}

export const ROAD_EDGE_D = band(16, 16);
export const ROAD_BED_D = band(11, 11);

/** The dashed line down the middle: two pixels on, two off. */
export const ROAD_DASH_D = (() => {
  let d = '';
  let i = 0;
  for (let x = ROAD_FROM; x < ROAD_TO; x += PX, i++) {
    if (i % 4 > 1) continue;
    d += rect(x, snap(roadY(x + PX / 2) - PX / 2), PX, PX);
  }
  return mergeRects(d);
})();

/** Where the traveller's feet go at x: on the pixel row of the dashes. */
export const roadFootY = (x: number) => snap(roadY(x) - PX / 2) + PX;

/** The ground the road runs on: everything below a bank a little above it. */
export const GROUND_D = (() => {
  const rnd = mulberry32(61);
  let d = '';
  let lift = 0;
  for (let x = ROAD_FROM; x < ROAD_TO; x += PX) {
    if (rnd() < 0.12) lift = Math.max(-2, Math.min(3, lift + (rnd() < 0.5 ? -1 : 1)));
    const y = snap(roadY(x + PX / 2) - 34) - lift * PX;
    d += d ? `V${y}H${x + PX}` : `M${x} ${y}H${x + PX}`;
  }
  return `${d}V${H + PX}H${ROAD_FROM}Z`;
})();

/** Grass along the road's upper verge, as single-pixel blades of one to three
 *  pixels, and the odd flower. */
export const VERGE_D = (() => {
  const rnd = mulberry32(77);
  let grass = '';
  let flowers = '';
  for (let x = ROAD_FROM; x < ROAD_TO; x += PX) {
    const y = snap(roadY(x + PX / 2) - 22);
    if (rnd() < 0.55) grass += rect(x, y - PX * Math.floor(rnd() * 3), PX, PX * 3);
    if (rnd() < 0.035) flowers += rect(x, y - PX * 3, PX, PX);
  }
  return { grass: mergeRects(grass), flowers };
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

export const SCENE = mergeAll({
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
      minH: 15,
      maxH: 25,
      sink: 20,
    }),
  },
  hills: {
    w: HILLS_W,
    ridge: hills,
    trees: forest({
      width: HILLS_W,
      on: hills,
      seed: 13,
      minGap: 12,
      maxGap: 46,
      minH: 25,
      maxH: 40,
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
      minGap: 12,
      maxGap: 30,
      minH: 40,
      maxH: 70,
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
  clouds: [cloud(64, 3), cloud(90, 8), cloud(52, 12)],
  sun: disc(15, 5),
  moon: crescent(6),
});
