/* Cut the world map into the five places the landing page lifts off it.
 *
 * `MapScroll` shows the painted map greyed out under "the Grey", and as the
 * reader scrolls each region pops up off the page in full colour, one at a
 * time, from the village at the top to the Summit at the bottom. Each piece is
 * the map's own pixels inside a hand-drawn outline, feathered so that when it
 * settles back down it melts into the map around it rather than sitting on it
 * like a sticker.
 *
 * Outlines are in source pixels (the map is 768 x 1376). The script writes the
 * cut-outs to `public/art/map/` and their boxes, as percentages of the map, to
 * `src/mapPieces.json`, so the component never hardcodes a coordinate.
 *
 * Run with `node scripts/build-map-pieces.mjs` after `world-map.webp` changes.
 * Like `build-art.mjs`, it is not part of the build and its outputs are
 * committed. */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'public', 'art', 'world-map.webp');
const OUT = path.join(root, 'public', 'art', 'map');
const MANIFEST = path.join(root, 'src', 'mapPieces.json');

/* How soft the edge is, in source pixels. Wide enough that a settled piece has
   no visible seam against the greyed map beneath it, narrow enough that the
   raised piece still reads as a cut-out with a shape. */
const FEATHER = 10;

const PIECES = [
  {
    id: 'village',
    points: [
      [22, 168],
      [120, 108],
      [300, 92],
      [480, 100],
      [600, 108],
      [700, 150],
      [722, 236],
      [690, 292],
      [480, 302],
      [300, 308],
      [120, 304],
      [22, 282],
    ],
  },
  {
    id: 'woods',
    points: [
      [96, 336],
      [210, 290],
      [400, 280],
      [560, 286],
      [664, 326],
      [690, 470],
      [646, 584],
      [470, 604],
      [330, 614],
      [168, 606],
      [104, 500],
    ],
  },
  {
    id: 'desert',
    points: [
      [106, 650],
      [240, 618],
      [410, 592],
      [560, 566],
      [640, 560],
      [710, 616],
      [724, 720],
      [624, 784],
      [500, 806],
      [384, 866],
      [248, 866],
      [116, 824],
    ],
  },
  {
    id: 'cliffs',
    points: [
      [300, 872],
      [420, 804],
      [556, 760],
      [626, 690],
      [706, 696],
      [768, 776],
      [768, 1000],
      [704, 1092],
      [560, 1146],
      [470, 1086],
      [372, 1074],
      [232, 1062],
      [196, 962],
      [220, 890],
    ],
  },
  {
    id: 'summit',
    points: [
      [292, 1098],
      [384, 1072],
      [482, 1104],
      [524, 1218],
      [494, 1332],
      [390, 1354],
      [268, 1322],
      [246, 1220],
    ],
  },
];

const pct = (n, of) => Number(((n / of) * 100).toFixed(3));

async function main() {
  await mkdir(OUT, { recursive: true });
  const { width: W, height: H } = await sharp(SRC).metadata();
  const manifest = [];

  for (const piece of PIECES) {
    const xs = piece.points.map((p) => p[0]);
    const ys = piece.points.map((p) => p[1]);
    const pad = FEATHER * 3;
    const left = Math.max(0, Math.min(...xs) - pad);
    const top = Math.max(0, Math.min(...ys) - pad);
    const right = Math.min(W, Math.max(...xs) + pad);
    const bottom = Math.min(H, Math.max(...ys) + pad);
    const w = right - left;
    const h = bottom - top;

    const poly = piece.points.map(([x, y]) => `${x - left},${y - top}`).join(' ');
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
        `<defs><filter id="f" x="-10%" y="-10%" width="120%" height="120%">` +
        `<feGaussianBlur stdDeviation="${FEATHER}"/></filter></defs>` +
        `<polygon points="${poly}" fill="#fff" stroke="#fff" stroke-width="${FEATHER}" ` +
        `stroke-linejoin="round" filter="url(#f)"/></svg>`,
    );
    const mask = await sharp(svg).extractChannel(0).toBuffer();

    const rgb = await sharp(SRC)
      .extract({ left, top, width: w, height: h })
      .removeAlpha()
      .toBuffer();
    const out = await sharp(rgb)
      .joinChannel(mask)
      .webp({ quality: 84, alphaQuality: 90, effort: 6 })
      .toBuffer();
    const file = `${piece.id}.webp`;
    await writeFile(path.join(OUT, file), out);

    manifest.push({
      id: piece.id,
      src: `/art/map/${file}`,
      width: w,
      height: h,
      left: pct(left, W),
      top: pct(top, H),
      w: pct(w, W),
      h: pct(h, H),
      /* Where the camera centres when this region is the one being told. */
      cx: pct(left + w / 2, W),
      cy: pct(top + h / 2, H),
    });
    console.log(`  ${file.padEnd(14)} ${w}x${h}  ${(out.length / 1024).toFixed(0)} KB`);
  }

  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
