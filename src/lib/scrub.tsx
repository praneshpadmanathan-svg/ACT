/* Scroll-linked motion for the landing page, without a library.

   Every registered element gets one CSS custom property, `--p`, between 0 and
   1, saying how far the reader has scrolled through it. The stylesheet does
   the rest with `calc()`, so a frame of scrolling is one rect read per element
   and a handful of style writes, and React never re-renders.

   Three ways to measure:

     pin    a tall section with a sticky stage inside: 0 when its top reaches
            the top of the screen, 1 when its bottom reaches the bottom. This is
            the "the page stops and the scene plays" kind.
     view   the element's whole pass across the screen: 0 as its top enters at
            the bottom edge, 1 as its bottom leaves at the top. For parallax.
     enter  a short reveal: 0 as its top enters at the bottom edge, 1 once it
            has risen to a little under halfway up the screen.

   This used to lean on CSS `animation-timeline`, which Safari on iPhone does
   not run, so on the phones most people would open this on nothing moved at
   all. Plain scroll events and `requestAnimationFrame` run everywhere.

   With reduced motion nothing is registered: every element sits at `--p: 1`
   and the stylesheet only animates inside `prefers-reduced-motion:
   no-preference`, so the page is laid out flat. */

import {
  createElement,
  useEffect,
  useRef,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from 'react';

export type ScrubMode = 'pin' | 'view' | 'enter';

interface Entry {
  el: HTMLElement;
  mode: ScrubMode;
  last: number;
  onProgress?: (p: number, el: HTMLElement) => void;
}

const entries = new Set<Entry>();
let frame = 0;
let listening = false;

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

function measure(e: Entry, vh: number) {
  const r = e.el.getBoundingClientRect();
  if (e.mode === 'pin') {
    const span = r.height - vh;
    return span > 0 ? -r.top / span : r.top <= 0 ? 1 : 0;
  }
  if (e.mode === 'view') return (vh - r.top) / (vh + r.height);
  return (vh - r.top) / (vh * 0.55);
}

function tick() {
  frame = 0;
  const vh = window.innerHeight;
  for (const e of entries) {
    const p = clamp01(measure(e, vh));
    if (p === e.last) continue;
    /* Skip changes too small to see, but always land exactly on the ends. */
    if (Math.abs(p - e.last) < 0.0008 && p !== 0 && p !== 1) continue;
    e.last = p;
    e.el.style.setProperty('--p', p.toFixed(4));
    e.onProgress?.(p, e.el);
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(tick);
}

function listen(on: boolean) {
  if (on === listening) return;
  listening = on;
  const fn = on ? window.addEventListener : window.removeEventListener;
  fn('scroll', schedule, { passive: true } as AddEventListenerOptions);
  fn('resize', schedule, { passive: true } as AddEventListenerOptions);
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Register `ref` for scroll progress. `onProgress` is for the rare thing CSS
 *  cannot do by itself, such as a number counting up. */
export function useScrub<T extends HTMLElement>(
  mode: ScrubMode,
  onProgress?: (p: number, el: HTMLElement) => void,
) {
  const ref = useRef<T | null>(null);
  const cb = useRef(onProgress);
  useEffect(() => {
    cb.current = onProgress;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.style.setProperty('--p', '1');
      cb.current?.(1, el);
      return;
    }
    const entry: Entry = { el, mode, last: -1, onProgress: (p, node) => cb.current?.(p, node) };
    entries.add(entry);
    listen(true);
    schedule();
    return () => {
      entries.delete(entry);
      if (!entries.size) listen(false);
    };
  }, [mode]);

  return ref;
}

/** An element whose `--p` follows the scroll. */
export function Scrub({
  as = 'div',
  mode = 'enter',
  className,
  style,
  onProgress,
  children,
  ...rest
}: {
  as?: ElementType;
  mode?: ScrubMode;
  className?: string;
  style?: CSSProperties;
  onProgress?: (p: number, el: HTMLElement) => void;
  children?: ReactNode;
  [attr: `aria-${string}` | `data-${string}`]: string | undefined;
  id?: string;
  tabIndex?: number;
}) {
  const ref = useScrub<HTMLElement>(mode, onProgress);
  return createElement(as, { ref, className, style, ...rest }, children);
}
