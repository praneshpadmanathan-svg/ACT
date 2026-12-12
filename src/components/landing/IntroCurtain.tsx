/* The landing page's opening title.

   About two seconds, once per visit: the dotted road inks itself across the
   dark, a signpost pops up for each of the four sections and the test at the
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

/* The road as drawn in the curtain: a wide, gentle S with five stops. */
const ROAD = 'M 20 92 C 110 92 120 40 200 46 S 300 96 380 74 S 470 30 500 34';
const STOPS = [
  { x: 92, y: 76 },
  { x: 196, y: 46 },
  { x: 300, y: 84 },
  { x: 404, y: 66 },
];
const SUMMIT = { x: 500, y: 34 };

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
        <svg viewBox="0 0 520 120" role="presentation">
          <defs>
            <mask id="intro-road-mask" maskUnits="userSpaceOnUse">
              <path
                className="intro-road-mask"
                d={ROAD}
                pathLength={1}
                fill="none"
                stroke="#fff"
                strokeWidth="12"
                strokeLinecap="round"
              />
            </mask>
          </defs>
          <path
            d={ROAD}
            fill="none"
            stroke="#e8b45a"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="0 12"
            mask="url(#intro-road-mask)"
          />
          {STOPS.map((s, i) => (
            <g
              key={REGION_ORDER[i]}
              className="intro-pin"
              style={{ animationDelay: `${0.32 + i * 0.2}s` }}
            >
              <line x1={s.x} y1={s.y} x2={s.x} y2={s.y - 24} stroke="#6b5043" strokeWidth="2" />
              <circle
                cx={s.x}
                cy={s.y - 26}
                r="5.5"
                fill={REGIONS[REGION_ORDER[i] ?? 'english'].color}
              />
            </g>
          ))}
          <g className="intro-pin" style={{ animationDelay: '1.12s' }}>
            <line
              x1={SUMMIT.x}
              y1={SUMMIT.y}
              x2={SUMMIT.x}
              y2={SUMMIT.y - 28}
              stroke="#6b5043"
              strokeWidth="2"
            />
            <path
              d={`M ${SUMMIT.x} ${SUMMIT.y - 28} l 16 4 l -16 5 z`}
              fill="oklch(var(--c-region-summit))"
            />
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
