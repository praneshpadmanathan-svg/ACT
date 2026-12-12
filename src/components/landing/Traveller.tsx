/* The traveller who walks the road in the landing scene, as a pixel sprite.

   Twelve art pixels wide and eighteen tall, facing right: a wide-brimmed hat,
   a cloak lit along its front edge by the sunset, a pack, and a lantern held
   out ahead. Drawn on a 12 x 18 box with the feet at the bottom centre, so
   RoadScene can stand it on the road by translating that point.

   There are three sets of legs: standing, and two walking frames. CSS shows
   the standing pair at rest and flips between the two walking frames while
   the page scrolls (see `.is-walking` in landing-scene.css), which is how a
   pixel walk cycle is done: frames, not rotation. */

import { sprite } from './sceneArt';

const BODY = [
  '....KKKK....',
  '...KHHHHK...',
  '...KhhhhK...',
  '.KKHHHHHHKK.',
  '....KSSSK...',
  '....KSSSSK..',
  '..KbKCCCK...',
  '.KBBbCCCRK..',
  '.KBBCCCCCSS.',
  '.KBBcCCCK.l.',
  '.KBBcCCRK.l.',
  '..KccCCCK.LL',
  '..KcCCCRK.LL',
  '..KcCCCCK.l.',
  '...KPPPPK...',
];

const LEGS = {
  stand: ['...KPKKPK...', '...KPK.KPK..', '..OOO..OOO..'],
  a: ['..KPK..KPK..', '.KPK....KPK.', '.OO......OO.'],
  b: ['...KPPK.....', '...KPPK.....', '...OOOO.....'],
};

const COLOURS: Array<[string, string]> = [
  ['K', '#160f1a'],
  ['H', '#3b2a3f'],
  ['h', '#c9873f'],
  ['S', '#f0bf8f'],
  ['C', '#6e3f4f'],
  ['c', '#4a2a3a'],
  ['R', '#f2b45f'],
  ['B', '#7a5236'],
  ['b', '#4d3324'],
  ['l', '#3a2a22'],
  ['P', '#2b2233'],
  ['O', '#1a1420'],
];

function Frame({ rows, y }: { rows: string[]; y: number }) {
  return (
    <>
      {COLOURS.map(([key, fill]) => {
        const d = sprite(rows, key, 0, y, 1);
        return d ? <path key={key} d={d} fill={fill} /> : null;
      })}
    </>
  );
}

export function Traveller() {
  return (
    <svg
      className="traveller-figure"
      viewBox="0 0 12 18"
      width="60"
      height="90"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <Frame rows={BODY} y={0} />
      <path className="tr-lantern" d={sprite(BODY, 'L', 0, 0, 1)} fill="#ffe39a" />
      <g className="tr-legs tr-legs-stand">
        <Frame rows={LEGS.stand} y={15} />
      </g>
      <g className="tr-legs tr-legs-a">
        <Frame rows={LEGS.a} y={15} />
      </g>
      <g className="tr-legs tr-legs-b">
        <Frame rows={LEGS.b} y={15} />
      </g>
    </svg>
  );
}
