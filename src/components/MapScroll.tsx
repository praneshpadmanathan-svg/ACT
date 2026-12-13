/* The map, told as you scroll.

   The painted world map sits in a frame under "the Grey" — desaturated and
   dim. As the reader scrolls down past the hero, the frame stays pinned and
   the camera moves down the map one region at a time. Each region is cut out
   of the map itself (`scripts/build-map-pieces.mjs`) and pops up off the page
   in full colour while its caption is told, then settles back into place, so
   the map fills with colour from the village at the top to the Summit at the
   bottom. At the end the camera pulls back and the whole map is in colour.

   Nothing happens on load: the hero above is unchanged and this only starts
   when the section reaches the top of the screen.

   Cost: one listener, attached only while the section is on screen, that
   reads one rect per frame and changes React state only when the step
   changes, which is seven times in the whole section. Everything that moves
   is a transform or an opacity, so it composites without layout or paint.

   Reduced motion: no pinning and no camera. The map is shown in full colour
   with every caption listed beside it. */

import { useEffect, useRef, useState } from 'react';
import { Art } from './Art';
import { Button } from './ui';
import { PATH_BY_ID } from '@/content/zones';
import pieces from '@/mapPieces.json';
import type { SectionId } from '@/types';

interface Piece {
  id: string;
  src: string;
  width: number;
  height: number;
  left: number;
  top: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

const PIECES = pieces as Piece[];

interface Stop {
  eyebrow: string;
  title: string;
  body: string;
  section?: SectionId;
  piece?: string;
}

/* Step 0 is the map under the Grey, steps 1 to 5 are the five places, and the
   last step is the whole map in colour. */
const STOPS: Stop[] = [
  {
    eyebrow: 'The map of the realm',
    title: 'The Gray has covered the realm.',
    body: 'Four regions and one road to the Summit. Keep scrolling to take them back, one at a time.',
  },
  {
    eyebrow: 'English · The Grammar Village',
    title: 'Make every sentence count.',
    body: 'Find the rule, see the pattern, and leave with a skill you can use again.',
    section: 'english',
    piece: 'village',
  },
  {
    eyebrow: 'Reading · The Enchanted Woods',
    title: 'Follow the evidence.',
    body: 'Slow down, look closer, and learn to find the line that proves your answer.',
    section: 'reading',
    piece: 'woods',
  },
  {
    eyebrow: 'Math · The Number Desert',
    title: 'Find your way through the problem.',
    body: 'From a first equation to a clever shortcut, build confidence one idea at a time.',
    section: 'math',
    piece: 'desert',
  },
  {
    eyebrow: 'Science · The Science Cliffs',
    title: 'Turn observations into understanding.',
    body: 'Read experiments, compare explanations, and make sense of the data in front of you.',
    section: 'science',
    piece: 'cliffs',
  },
  {
    eyebrow: 'The Summit',
    title: 'A timed test at the end of the road.',
    body: 'A practice test and a scored report that names the topics costing you points.',
    piece: 'summit',
  },
  {
    eyebrow: 'The whole road',
    title: 'Every region, end to end.',
    body: 'Every landmark on the map is one ACT skill. Start at the village and climb.',
  },
];

const LAST = STOPS.length - 1;

/* Where the camera looks at each step, and how close. The translate is
   clamped so the map's edge never comes into the frame. */
function camera(step: number) {
  const stop = STOPS[step];
  const piece = stop?.piece ? PIECES.find((p) => p.id === stop.piece) : undefined;
  if (!piece) return { x: 0, y: 0, z: 1 };
  const z = piece.id === 'summit' ? 1.6 : 1.45;
  const limit = 50 - 50 / z;
  const clamp = (n: number) => Math.max(-limit, Math.min(limit, n));
  return { x: clamp(50 - piece.cx), y: clamp(50 - piece.cy), z };
}

/* The camera between stops: it rests on each stop at the middle of that stop's
   stretch of scroll and eases to the next, so the map is always moving while
   the reader scrolls. */
function cameraAt(p: number) {
  const pos = p * STOPS.length - 0.5;
  const a = Math.max(0, Math.min(LAST, Math.floor(pos)));
  const b = Math.min(LAST, a + 1);
  const raw = Math.max(0, Math.min(1, pos - a));
  const t = raw * raw * (3 - 2 * raw);
  const from = camera(a);
  const to = camera(b);
  const mix = (x: number, y: number) => x + (y - x) * t;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), z: mix(from.z, to.z) };
}

const transformOf = (c: { x: number; y: number; z: number }) =>
  `scale(${c.z.toFixed(4)}) translate(${c.x.toFixed(3)}%, ${c.y.toFixed(3)}%)`;

function pieceState(index: number, step: number) {
  const at = index + 1;
  if (step === at) return 'is-up';
  if (step > at) return 'is-set';
  return '';
}

export function MapScroll({ onBegin }: { onBegin: () => void }) {
  const ref = useRef<HTMLElement | null>(null);
  const cameraRef = useRef<HTMLDivElement | null>(null);
  /* Read once at mount. This screen only ever renders in the browser. */
  const [still] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [step, setStep] = useState(still ? LAST : 0);

  useEffect(() => {
    const el = ref.current;
    if (!el || still) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const span = rect.height - window.innerHeight;
      const p = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0;
      el.style.setProperty('--map-p', p.toFixed(4));
      if (cameraRef.current) cameraRef.current.style.transform = transformOf(cameraAt(p));
      setStep(Math.min(LAST, Math.floor(p * STOPS.length)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    let listening = false;
    const io = new IntersectionObserver(([entry]) => {
      const near = Boolean(entry?.isIntersecting);
      if (near && !listening) {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        listening = true;
        onScroll();
      } else if (!near && listening) {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        listening = false;
      }
    });
    io.observe(el);
    measure();

    return () => {
      io.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [still]);

  /* The region list doubles as a way to jump to a stop. */
  const goTo = (target: number) => {
    const el = ref.current;
    if (!el || still) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + ((target + 0.5) / STOPS.length) * span, behavior: 'smooth' });
  };

  return (
    <section
      ref={ref}
      className={`map-scroll${still ? ' map-scroll--still' : ''}`}
      data-step={step}
      data-final={step === LAST ? '' : undefined}
      aria-label="The map of the realm"
    >
      <div className="map-stage">
        {/* The same map, blown up and blurred to fill the screen behind the
            frame, so the scene runs edge to edge on a wide desktop. */}
        <div className="map-backdrop" aria-hidden="true">
          <Art name="world-map" sizes="40vw" className="h-full w-full select-none object-cover" />
        </div>
        <div className="map-copy">
          <ol className="map-rail" aria-label="Places on the map">
            {STOPS.slice(1, LAST).map((stop, i) => {
              const at = i + 1;
              return (
                <li key={stop.eyebrow}>
                  <button
                    type="button"
                    tabIndex={still ? -1 : 0}
                    aria-current={step === at ? 'step' : undefined}
                    data-done={step > at ? '' : undefined}
                    onClick={() => goTo(at)}
                  >
                    <span className="num">0{at}</span>
                    {stop.eyebrow.split(' · ').pop()}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="map-captions">
            {STOPS.map((stop, i) => {
              const live = still ? i > 0 && i < LAST : step === i;
              const landmarks = stop.section ? PATH_BY_ID[stop.section]?.nodes.length : undefined;
              return (
                <div
                  key={stop.eyebrow}
                  className="map-caption"
                  data-live={live ? '' : undefined}
                  aria-hidden={live ? undefined : true}
                >
                  <p className="eyebrow">{stop.eyebrow}</p>
                  <h2 className="heading text-[clamp(1.45rem,3vw,2.15rem)] leading-tight text-parchment-light">
                    {stop.title}
                  </h2>
                  <p className="font-read text-[15.5px] leading-relaxed text-parchment-dim">
                    {stop.body}
                  </p>
                  {landmarks ? (
                    <p className="label-sm">
                      <b className="num text-gold">{landmarks}</b> skill landmarks
                    </p>
                  ) : null}
                  {i === LAST && (
                    <Button variant="primary" trailing onClick={onBegin}>
                      Start your journey
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="map-frame">
          <div className="map-camera" ref={cameraRef}>
            <div className="map-base map-base--grey">
              <Art
                name="world-map"
                sizes="(max-width: 767px) 100vw, 50vh"
                className="h-full w-full select-none"
              />
            </div>
            <div className="map-base map-base--colour" aria-hidden="true">
              <Art
                name="world-map"
                sizes="(max-width: 767px) 100vw, 50vh"
                className="h-full w-full select-none"
              />
            </div>
            <div className="map-fog" aria-hidden="true" />
            {PIECES.map((piece, i) => (
              <div
                key={piece.id}
                className={`map-piece ${pieceState(i, step)}`}
                style={{
                  left: `${piece.left}%`,
                  top: `${piece.top}%`,
                  width: `${piece.w}%`,
                  height: `${piece.h}%`,
                }}
                aria-hidden="true"
              >
                <span className="map-piece-shadow" />
                <img
                  src={piece.src}
                  width={piece.width}
                  height={piece.height}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="map-piece-img art-heavy"
                />
              </div>
            ))}
          </div>
          <div className="map-vignette" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
