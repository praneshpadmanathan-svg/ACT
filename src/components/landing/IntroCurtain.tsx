/* The landing page's opening title.

   About two seconds, once per visit: the pixel road inks itself across the
   dark, a dash at a time, a signpost pops up for each of the four sections and the test at the
   end, the name rises in, and the curtain lifts off the landscape behind it.

   It never plays twice in a session, never for reduced motion, never when the
   page opens scrolled down (a back navigation or an anchor), and never in a
   tab opened in the background. Any key, click, wheel or touch skips it. The
   whole thing is CSS; this component only decides whether to mount it and
   when to take it away. */

import { useEffect, useState } from 'react';
import { REGIONS, REGION_ORDER } from '@/content/regionFlavor';

const SEEN_KEY = 'act-intro-seen';
/** How long the curtain is on screen, matching landing-scene.css. */
const LIFT_AT_MS = 1750;
const DONE_AT_MS = 2700;
/** Seconds the landscape behind waits before rising in. */
export const INTRO_HANDOFF_S = 1.6;

/** Whether the intro will play on this visit. Read once, before first paint. */
export function shouldPlayIntro(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
  } catch {
    /* Storage blocked: play it, it costs two seconds. */
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.scrollY > 40 || window.location.hash.length > 2) return false;
  if (document.visibilityState === 'hidden') return false;
  return true;
}

/* The road as drawn in the curtain, in the scene's pixel style: a gentle S
   of square dashes on a 4-unit grid, inked in one dash after another, with
   five stops along it. */
const G = 4;
const ROAD_FROM = 20;
const ROAD_TO = 500;
const roadY = (x: number) => {
  const u = (x - ROAD_FROM) / (ROAD_TO - ROAD_FROM);
  return 66 - 24 * Math.sin(u * Math.PI * 2.2 + 0.35) - u * 14;
};
const snapG = (v: number) => Math.round(v / G) * G;
const DASHES: Array<{ x: number; y: number; t: number }> = [];
for (let x = ROAD_FROM, i = 0; x < ROAD_TO; x += G, i++) {
  if (i % 4 > 1) continue;
  DASHES.push({ x, y: snapG(roadY(x)), t: (x - ROAD_FROM) / (ROAD_TO - ROAD_FROM) });
}
const stop = (x: number) => ({ x: snapG(x), y: snapG(roadY(x)) });
const STOPS = [stop(96), stop(196), stop(300), stop(404)];
const SUMMIT = stop(492);

export function IntroCurtain({ onDone }: { onDone: () => void }) {
  const [skipping, setSkipping] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
    let doneTimer = window.setTimeout(onDone, DONE_AT_MS);
    const skip = () => {
      setSkipping(true);
      window.clearTimeout(doneTimer);
      doneTimer = window.setTimeout(onDone, 480);
      remove();
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    const remove = () => events.forEach((e) => window.removeEventListener(e, skip));
    events.forEach((e) => window.addEventListener(e, skip, { passive: true, once: true }));
    /* Past the lift there is nothing left to skip. */
    const stopListening = window.setTimeout(remove, LIFT_AT_MS);
    return () => {
      remove();
      window.clearTimeout(doneTimer);
      window.clearTimeout(stopListening);
    };
  }, [onDone]);

  const name = 'ACT Command';

  return (
    <div className={`intro-curtain ${skipping ? 'is-skipping' : ''}`} aria-hidden="true">
      <div className="intro-curtain-inner">
        <svg viewBox="0 0 520 120" role="presentation" shapeRendering="crispEdges">
          {DASHES.map((d) => (
            <rect
              key={d.x}
              className="intro-dash"
              x={d.x}
              y={d.y - G / 2}
              width={G}
              height={G}
              fill="#e8b45a"
              style={{ animationDelay: `${(0.15 + d.t * 1.05).toFixed(3)}s` }}
            />
          ))}
          {STOPS.map((s, i) => (
            <g
              key={REGION_ORDER[i]}
              className="intro-pin"
              style={{ animationDelay: `${0.32 + i * 0.2}s` }}
            >
              <rect x={s.x - 1} y={s.y - 24} width={G / 2} height={22} fill="#6b5043" />
              <rect
                x={s.x - G}
                y={s.y - 32}
                width={G * 2}
                height={G * 2}
                fill={REGIONS[REGION_ORDER[i] ?? 'english'].color}
              />
            </g>
          ))}
          <g className="intro-pin" style={{ animationDelay: '1.12s' }}>
            <rect x={SUMMIT.x - 1} y={SUMMIT.y - 30} width={G / 2} height={28} fill="#6b5043" />
            {[0, 1, 2].map((k) => (
              <rect
                key={k}
                x={SUMMIT.x + 1}
                y={SUMMIT.y - 30 + k * G}
                width={G * (3 - k) + (k === 1 ? 0 : 2)}
                height={G}
                fill="oklch(var(--c-region-summit))"
              />
            ))}
          </g>
        </svg>
        <p className="intro-wordmark wordmark" translate="no">
          {[...name].map((ch, i) => (
            <span key={i} style={{ animationDelay: `${0.62 + i * 0.035}s` }}>
              {ch}
            </span>
          ))}
        </p>
        <p className="intro-tagline">Four roads to test day</p>
      </div>
    </div>
  );
}
