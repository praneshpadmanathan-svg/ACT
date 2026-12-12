/* The landing page's opening scene: a dusk landscape you walk through by
   scrolling.

   The section is several screens tall and holds a sticky, full-viewport stage.
   Scrolling through the section moves a traveller along the road from the
   first region to the test at the end; the camera pans to follow, every layer
   of the landscape slides at its own depth, the sun goes down, lamps come on
   in the village and the stars come out. As the traveller reaches each of the
   four roads' signposts, the words beside it change to describe that section.

   How it stays smooth:

     - Every layer is its own element moved only by `transform`, so the
       browser composites the pan instead of repainting the landscape.
     - One scroll handler, throttled to one run per frame, writes a handful of
       CSS variables (`--cam`, `--lift`, `--p`) on the stage. Each layer reads
       them through `calc()` with its own depth, so there is one write per
       frame however many layers there are.
     - The handler only listens while the section is on screen, and the
       ambient loops (clouds, birds, fireflies) pause when it is not.

   With reduced motion the scene is a single still frame at dusk with the
   opening words on it, and the four signposts' words are not shown. */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { H, WORLD_W, ROAD_D, GROUND_D, VERGE_D, SCENE, layerWidth } from './sceneArt';
import { Traveller } from './Traveller';
import { REGIONS, REGION_ORDER } from '@/content/regionFlavor';
import { PATH_BY_ID } from '@/content/zones';
import type { SectionId } from '@/types';

/* ------------------------------------------------------------------ beats */

const SECTION_NAME: Record<SectionId, string> = {
  english: 'English',
  reading: 'Reading',
  math: 'Math',
  science: 'Science',
};

const SECTION_LINE: Record<SectionId, string> = {
  english:
    'Punctuation, sentence structure and word choice. Each landmark is one rule the test checks, with the trap it sets.',
  reading:
    'Main ideas, inference, and paired passages. You practise reading closely without running out of time.',
  math: 'Algebra through trigonometry, one skill per landmark, with the mistake people usually make on each.',
  science:
    'Graphs, tables and experiments. Most of the section is reading data, and that is what this road teaches.',
};

/** Where each signpost stands, as a fraction of the road's length. */
const PIN_AT = [0.2, 0.39, 0.58, 0.77];
const SUMMIT_AT = 0.95;
/** Where the traveller starts and stops. */
const WALK_FROM = 0.035;
const WALK_TO = 0.975;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};

/* ----------------------------------------------------------------- layers */

/** A landscape layer: a bottom-anchored SVG as wide as its depth needs. */
function Layer({
  depth,
  width,
  className,
  children,
  enter,
}: {
  depth: number;
  width: number;
  className?: string;
  children: ReactNode;
  enter: number;
}) {
  return (
    <div
      className={`scene-layer ${className ?? ''}`}
      style={{ ['--d' as string]: depth, ['--w' as string]: width, ['--enter' as string]: enter }}
    >
      <div className="scene-layer-in">
        <svg
          viewBox={`0 0 ${width} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {children}
        </svg>
      </div>
    </div>
  );
}

const FIREFLIES = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 37) % 100,
  top: 62 + ((i * 53) % 26),
  delay: (i * 0.73) % 5,
  dur: 4 + ((i * 1.3) % 3),
}));

const BIRDS = [
  { x: 0, y: 0, s: 1 },
  { x: 26, y: 10, s: 0.8 },
  { x: 50, y: 3, s: 0.9 },
  { x: 14, y: 22, s: 0.7 },
  { x: 70, y: 16, s: 0.75 },
];

/* ------------------------------------------------------------------ scene */

interface Props {
  /** The site header, laid over the top of the stage. */
  header: ReactNode;
  /** The opening words and buttons. */
  hero: ReactNode;
  /** The last beat's call to action. */
  finale: ReactNode;
  /** Seconds before the landscape rises in (the intro plays first). */
  enterDelay: number;
}

export function RoadScene({ header, hero, finale, enterDelay }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const roadRef = useRef<SVGPathElement>(null);
  const travellerRef = useRef<HTMLDivElement>(null);
  const pinRefs = useRef<Array<HTMLDivElement | null>>([]);
  const beatRefs = useRef<Array<HTMLDivElement | null>>([]);

  const [still, setStill] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = () => setStill(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const road = roadRef.current;
    const traveller = travellerRef.current;
    if (!section || !stage || !road || !traveller) return;

    /* The road, sampled once into a table so a frame never calls into SVG
       geometry. 600 samples is under 5 world units apart. */
    const N = 600;
    const lx = new Float32Array(N + 1);
    const ly = new Float32Array(N + 1);
    if (typeof road.getTotalLength === 'function') {
      const total = road.getTotalLength();
      for (let i = 0; i <= N; i++) {
        const pt = road.getPointAtLength((total * i) / N);
        lx[i] = pt.x;
        ly[i] = pt.y;
      }
    } else {
      /* No SVG geometry (a test environment): a straight road is enough. */
      for (let i = 0; i <= N; i++) {
        lx[i] = (WORLD_W * i) / N;
        ly[i] = H * 0.88;
      }
    }
    const at = (f: number) => {
      const t = clamp(f) * N;
      const i = Math.min(N - 1, Math.floor(t));
      const k = t - i;
      return {
        x: lx[i]! + (lx[i + 1]! - lx[i]!) * k,
        y: ly[i]! + (ly[i + 1]! - ly[i]!) * k,
        slope: Math.atan2(ly[i + 1]! - ly[i]!, lx[i + 1]! - lx[i]!),
      };
    };

    let scale = 1;
    let viewW = 1600;
    let stageH = 0;
    let offsetY = 0;

    const measure = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      stageH = h;
      /* Fill the height; if the stage is so wide that the world would run
         out before the screen does, scale up and let the sky crop instead. */
      scale = Math.max(h / H, w / (WORLD_W - 200));
      viewW = w / scale;
      offsetY = h - H * scale;
      stage.style.setProperty('--s', String(scale));
      stage.style.setProperty('--oy', `${offsetY}px`);
      stage.style.setProperty('--stage-h', `${h}px`);
      /* Signposts stand on the road; their positions only change on resize. */
      [...PIN_AT, SUMMIT_AT].forEach((f, i) => {
        const el = pinRefs.current[i];
        if (!el) return;
        const pt = at(f);
        el.style.transform = `translate3d(${pt.x * scale}px, ${pt.y * scale + offsetY}px, 0)`;
      });
    };

    let lastP = -1;
    let walkTimer = 0;
    const reached: boolean[] = [];
    let activeBeat = -1;

    const render = (forceP?: number) => {
      let p: number;
      if (forceP !== undefined) p = forceP;
      else {
        const box = section.getBoundingClientRect();
        const travel = section.offsetHeight - stageH;
        p = travel > 0 ? clamp(-box.top / travel) : 0;
      }
      const f = WALK_FROM + (WALK_TO - WALK_FROM) * p;
      const pt = at(f);
      const maxCam = Math.max(0, WORLD_W - viewW);
      const cam = clamp(pt.x - viewW * 0.4, 0, maxCam);
      const lift = p * 46 * scale;

      stage.style.setProperty('--p', p.toFixed(4));
      stage.style.setProperty('--cam', `${(cam * scale).toFixed(2)}px`);
      stage.style.setProperty('--lift', `${lift.toFixed(2)}px`);

      /* The road layer moves at depth 1 and lifts by (0.3 - 1) of `--lift`;
         the traveller stands on it, so it follows the same sum. */
      const tx = (pt.x - cam) * scale;
      const ty = pt.y * scale + offsetY - lift * 0.7;
      const tilt = (pt.slope * 180) / Math.PI;
      traveller.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${(tilt * 0.5).toFixed(2)}deg)`;

      if (lastP >= 0 && Math.abs(p - lastP) > 0.0002 && forceP === undefined) {
        stage.classList.add('is-walking');
        stage.classList.toggle('is-back', p < lastP);
        window.clearTimeout(walkTimer);
        walkTimer = window.setTimeout(() => stage.classList.remove('is-walking'), 180);
      }
      lastP = p;

      [...PIN_AT, SUMMIT_AT].forEach((at, i) => {
        const now = f >= at - 0.004;
        if (now !== reached[i]) {
          reached[i] = now;
          pinRefs.current[i]?.classList.toggle('is-reached', now);
        }
      });

      /* Beats: the opening words, one per signpost, then the summit. Each
         fades over a short stretch of road on either side of its post. */
      const weights = [
        1 - smooth((p - 0.05) / 0.08),
        ...PIN_AT.map((c) => 1 - smooth((Math.abs(f - c) - 0.045) / 0.05)),
        smooth((f - (SUMMIT_AT - 0.08)) / 0.05),
      ];
      let best = 0;
      weights.forEach((w, i) => {
        const el = beatRefs.current[i];
        if (!el) return;
        el.style.opacity = w.toFixed(3);
        el.style.transform = `translate3d(0, ${((1 - w) * 18).toFixed(1)}px, 0)`;
        if (w > weights[best]!) best = i;
      });
      if (best !== activeBeat) {
        activeBeat = best;
        beatRefs.current.forEach((el, i) => {
          if (!el) return;
          el.dataset.active = i === best ? 'true' : 'false';
        });
      }
    };

    measure();

    if (still) {
      render(0);
      return;
    }

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        render();
      });
    };
    const onResize = () => {
      measure();
      render();
    };

    /* Listen only while the section is near the screen, and pause the
       ambient loops while it is not. */
    let listening = false;
    if (typeof IntersectionObserver === 'undefined') {
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);
      render();
      return () => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        cancelAnimationFrame(frame);
        window.clearTimeout(walkTimer);
      };
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        const on = entry?.isIntersecting ?? false;
        stage.classList.toggle('is-offscreen', !on);
        if (on && !listening) {
          window.addEventListener('scroll', onScroll, { passive: true });
          listening = true;
          render();
        } else if (!on && listening) {
          window.removeEventListener('scroll', onScroll);
          listening = false;
        }
      },
      { rootMargin: '200px 0px' },
    );
    io.observe(section);
    window.addEventListener('resize', onResize);
    render();

    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frame);
      window.clearTimeout(walkTimer);
    };
  }, [still]);

  /* A focused control inside a faded beat would be invisible: scroll the beat
     into its stretch of road first. */
  const bringBeatIntoView = (index: number) => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!section || !stage || still) return;
    const travel = section.offsetHeight - stage.clientHeight;
    const f = index === 0 ? WALK_FROM : index <= PIN_AT.length ? (PIN_AT[index - 1] ?? 1) : 1;
    const p = index === 0 ? 0 : clamp((f - WALK_FROM) / (WALK_TO - WALK_FROM));
    const top = section.getBoundingClientRect().top + window.scrollY + travel * p;
    if (Math.abs(window.scrollY - top) > 4) window.scrollTo({ top, behavior: 'auto' });
  };

  const hillsWindows = SCENE.hills.windows;
  const enterStyle = { ['--enter-delay' as string]: `${enterDelay}s` };

  return (
    <section
      ref={sectionRef}
      className="road-scene"
      data-still={still ? 'true' : 'false'}
      aria-labelledby="landing-title"
    >
      <div ref={stageRef} className="scene-stage is-entering" style={enterStyle}>
        {/* ---------------------------------------------------------- sky */}
        <div className="scene-sky" aria-hidden="true" />
        <div className="scene-sky-night" aria-hidden="true" />

        <Layer depth={0.03} width={3200} className="scene-stars" enter={0}>
          <path d={SCENE.stars.d} fill="#fff4dc" />
        </Layer>
        <div className="scene-twinkles" aria-hidden="true">
          {SCENE.stars.bright.slice(0, 12).map((s, i) => (
            <span
              key={i}
              style={{
                left: `${((s.x / 3200) * 100 * 1.7) % 100}%`,
                top: `${(s.y / H) * 100}%`,
                animationDelay: `${(i * 0.61) % 4}s`,
              }}
            />
          ))}
        </div>

        <div className="scene-moon" aria-hidden="true" />
        <div className="scene-sun" aria-hidden="true">
          <span className="scene-sun-halo" />
          <span className="scene-sun-disc" />
        </div>

        <div className="scene-birds" aria-hidden="true">
          {BIRDS.map((b, i) => (
            <svg
              key={i}
              viewBox="0 0 24 10"
              style={{
                left: `${b.x}px`,
                top: `${b.y}px`,
                width: `${22 * b.s}px`,
                animationDelay: `${i * 0.13}s`,
              }}
            >
              <path
                d="M1 7 Q6 1 12 6 Q18 1 23 7"
                stroke="#2a1c28"
                strokeWidth="1.8"
                fill="none"
                strokeLinecap="round"
              />
            </svg>
          ))}
        </div>

        {/* ---------------------------------------------------- landscape */}
        <Layer depth={0.16} width={SCENE.far.w} className="scene-far" enter={1}>
          <defs>
            <linearGradient id="g-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.3" stopColor="#9a6a80" />
              <stop offset="0.75" stopColor="#6a4566" />
            </linearGradient>
          </defs>
          <path d={SCENE.far.ridge.fill} fill="url(#g-far)" />
          <path d={SCENE.far.ridge.facets} fill="#f4b98a" opacity="0.22" />
          <path
            d={SCENE.far.ridge.rim}
            fill="none"
            stroke="#ffd2a1"
            strokeOpacity="0.5"
            strokeWidth="1.6"
          />
        </Layer>

        <div className="scene-haze scene-haze-high" aria-hidden="true" />

        <Layer depth={0.3} width={SCENE.range.w} className="scene-range" enter={2}>
          <defs>
            <linearGradient id="g-range" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.45" stopColor="#5e3c5a" />
              <stop offset="0.9" stopColor="#3b2744" />
            </linearGradient>
          </defs>
          <path d={SCENE.range.ridge.fill} fill="url(#g-range)" />
          <path d={SCENE.range.ridge.facets} fill="#e8956a" opacity="0.18" />
          <path
            d={SCENE.range.ridge.rim}
            fill="none"
            stroke="#f6a876"
            strokeOpacity="0.38"
            strokeWidth="1.4"
          />
          <path d={SCENE.range.trees} fill="#3a2642" />
        </Layer>

        <div className="scene-clouds" aria-hidden="true">
          <span className="cloud cloud-a" />
          <span className="cloud cloud-b" />
          <span className="cloud cloud-c" />
        </div>

        <div className="scene-haze scene-haze-low" aria-hidden="true" />

        <Layer depth={0.5} width={SCENE.hills.w} className="scene-hills" enter={3}>
          <defs>
            <linearGradient id="g-hills" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.62" stopColor="#3d2a42" />
              <stop offset="0.95" stopColor="#271c2e" />
            </linearGradient>
          </defs>
          <path d={SCENE.hills.ridge.fill} fill="url(#g-hills)" />
          <path
            d={SCENE.hills.ridge.rim}
            fill="none"
            stroke="#d98a63"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
          <path d={SCENE.hills.trees} fill="#2c2033" />
          <path d={SCENE.hills.houses} fill="#2a1e2e" />
        </Layer>
        {/* The village's windows, as their own layer so they can light up
            without repainting the hills. */}
        <Layer depth={0.5} width={SCENE.hills.w} className="scene-lamps" enter={3}>
          <path d={hillsWindows} fill="#ffcf7a" />
        </Layer>

        <Layer depth={0.72} width={SCENE.wood.w} className="scene-wood" enter={4}>
          <defs>
            <linearGradient id="g-wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.7" stopColor="#261b2b" />
              <stop offset="1" stopColor="#18121c" />
            </linearGradient>
          </defs>
          <path d={SCENE.wood.ridge.fill} fill="url(#g-wood)" />
          <path d={SCENE.wood.trees} fill="#1e1623" />
        </Layer>

        <div className="scene-veil" aria-hidden="true" />

        {/* -------------------------------------------------------- road */}
        <Layer depth={1} width={layerWidth(1)} className="scene-road" enter={5}>
          <defs>
            <linearGradient id="g-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.76" stopColor="#1d1520" />
              <stop offset="1" stopColor="#0e0a10" />
            </linearGradient>
          </defs>
          <path d={GROUND_D} fill="url(#g-ground)" />
          <path d={VERGE_D} fill="#2b1f2c" />
          <path d={ROAD_D} fill="none" stroke="#2b1e1c" strokeWidth="30" strokeLinecap="round" />
          <path d={ROAD_D} fill="none" stroke="#4a3429" strokeWidth="22" strokeLinecap="round" />
          {/* The signature: the inked dotted line down the middle. */}
          <path
            ref={roadRef}
            d={ROAD_D}
            fill="none"
            stroke="#e8b45a"
            strokeOpacity="0.85"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray="0 16"
          />
        </Layer>

        <div className="scene-pins" style={{ ['--enter' as string]: 5 }} aria-hidden="true">
          <div className="scene-pins-in">
            {REGION_ORDER.map((id, i) => (
              <div
                key={id}
                ref={(el) => {
                  pinRefs.current[i] = el;
                }}
                className="scene-pin"
                style={{ ['--pin' as string]: REGIONS[id].color }}
              >
                <span className="scene-pin-post" />
                <span className="scene-pin-flag" />
                <span className="scene-pin-label">{SECTION_NAME[id]}</span>
              </div>
            ))}
            <div
              ref={(el) => {
                pinRefs.current[PIN_AT.length] = el;
              }}
              className="scene-pin scene-pin-summit"
              style={{ ['--pin' as string]: 'oklch(var(--c-region-summit))' }}
            >
              <span className="scene-pin-post" />
              <span className="scene-pin-flag" />
              <span className="scene-pin-label">The test</span>
            </div>
          </div>
        </div>

        <div ref={travellerRef} className="traveller" aria-hidden="true">
          <div className="traveller-in">
            <span className="traveller-glow" />
            <Traveller />
          </div>
        </div>

        <div className="scene-fireflies" aria-hidden="true">
          {FIREFLIES.map((ff, i) => (
            <span
              key={i}
              style={{
                left: `${ff.left}%`,
                top: `${ff.top}%`,
                animationDelay: `${ff.delay}s`,
                animationDuration: `${ff.dur}s`,
              }}
            />
          ))}
        </div>

        <Layer depth={1.32} width={SCENE.front.w} className="scene-front" enter={6}>
          <path d={SCENE.front.ridge.fill} fill="#0b080c" />
          <path d={SCENE.front.trees} fill="#0b080c" />
        </Layer>

        <div className="scene-scrim" aria-hidden="true" />

        {/* ------------------------------------------------------- words */}
        <div className="scene-header">{header}</div>

        <div className="scene-beats">
          <div
            ref={(el) => {
              beatRefs.current[0] = el;
            }}
            className="scene-beat scene-beat-hero"
            data-active="true"
            onFocusCapture={() => bringBeatIntoView(0)}
          >
            {hero}
          </div>
          {REGION_ORDER.map((id, i) => (
            <div
              key={id}
              ref={(el) => {
                beatRefs.current[i + 1] = el;
              }}
              className="scene-beat"
              data-active="false"
            >
              <p className="scene-beat-kicker">
                <span
                  className="scene-beat-dot"
                  style={{ background: REGIONS[id].color }}
                  aria-hidden="true"
                />
                {REGIONS[id].title}
              </p>
              <h2 className="scene-beat-title">{SECTION_NAME[id]}</h2>
              <p className="scene-beat-line">{SECTION_LINE[id]}</p>
              <p className="scene-beat-meta">
                {PATH_BY_ID[id]?.nodes.length ?? 0} landmarks on this road
              </p>
            </div>
          ))}
          <div
            ref={(el) => {
              beatRefs.current[PIN_AT.length + 1] = el;
            }}
            className="scene-beat scene-beat-finale"
            data-active="false"
            onFocusCapture={() => bringBeatIntoView(PIN_AT.length + 1)}
          >
            {finale}
          </div>
        </div>

        <div className="scene-cue" aria-hidden="true">
          <span>Scroll to walk the road</span>
          <span className="scene-cue-line" />
        </div>
      </div>
    </section>
  );
}
