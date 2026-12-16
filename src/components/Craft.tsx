/* The small, high-craft interactions: a magnetic call to action, a button you
 * hold to confirm, a button that turns into its own progress bar, a heart that
 * fills like liquid, and the fade that hands a loading skeleton over to the
 * real screen.
 *
 * All of them animate `transform` and `opacity` only, and each one has a plain
 * version for anyone with reduced motion turned on. */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { attachMagnetic, attachVelocityTilt, takeSkeleton } from '@/lib/craft';
import { cx } from '@/lib/utils';
import { Glyph } from './Icon';

/* -------------------------------------------------------------- magnetic */

/** Wraps a call to action so it leans toward a nearby mouse pointer. Mark the
 *  label inside with `data-magnetic-label` to give it a little extra drift. */
export function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => (ref.current ? attachMagnetic(ref.current) : undefined), []);
  return (
    <span ref={ref} className={cx('craft-magnetic', className)}>
      {children}
    </span>
  );
}

/* ---------------------------------------------------------- velocity tilt */

/** Gives every child matching `selector` the velocity tilt. Returns a ref for
 *  the container, so a mapped list does not need a hook per item. */
export function useVelocityTilt<T extends HTMLElement>(selector: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const offs = Array.from(root.querySelectorAll<HTMLElement>(selector)).map((el) => {
      el.classList.add('craft-tilt');
      const off = attachVelocityTilt(el);
      return () => {
        off();
        el.classList.remove('craft-tilt');
      };
    });
    return () => offs.forEach((off) => off());
  }, [selector]);
  return ref;
}

/* ------------------------------------------------------- hold to confirm */

/**
 * A destructive button you press and hold instead of answering a pop-up.
 *
 * A fill sweeps across the button while it is held; let go early and it drains
 * back. Works with a mouse, a finger, and Space or Enter held on the keyboard.
 */
export function HoldButton({
  children,
  holdMs = 1300,
  onConfirm,
  disabled,
  className,
  hint = 'Press and hold to confirm',
}: {
  children: ReactNode;
  holdMs?: number;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  hint?: string;
}) {
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  const hintId = useId();

  const start = () => {
    if (disabled || done) return;
    window.clearTimeout(timer.current);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      setDone(true);
      navigator.vibrate?.(18);
      onConfirm();
      window.setTimeout(() => setDone(false), 900);
    }, holdMs);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      start();
    }
  };
  const onKeyUp = (e: ReactKeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') stop();
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className={cx(
          'btn btn-danger craft-hold',
          holding && 'is-holding',
          done && 'is-done',
          className,
        )}
        style={{ '--hold-ms': `${holdMs}ms` } as React.CSSProperties}
        aria-describedby={hintId}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={stop}
      >
        <span className="craft-hold-fill" aria-hidden="true" />
        <span className="craft-hold-label">{children}</span>
      </button>
      <span id={hintId} className="sr-only">
        {hint}
      </span>
    </>
  );
}

/* ----------------------------------------------------- button to progress */

export type ProgressState = 'idle' | 'working' | 'done';

/**
 * A button that becomes its own progress bar.
 *
 * Idle, it is an ordinary button. While `state` is `working` the label lifts
 * away and a bar fills across the button, creeping toward the end without
 * claiming to be finished. When `state` turns `done` the bar completes and a
 * check drops in where the label was.
 */
export function ProgressButton({
  state,
  children,
  workingLabel,
  doneLabel,
  variant = 'primary',
  type = 'button',
  onClick,
  className,
  disabled,
}: {
  state: ProgressState;
  children: ReactNode;
  workingLabel: string;
  doneLabel: string;
  variant?: 'primary' | 'ghost';
  type?: 'button' | 'submit';
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || state !== 'idle'}
      aria-busy={state === 'working'}
      className={cx(
        'btn craft-progress',
        variant === 'primary' ? 'btn-primary' : 'btn-ghost',
        state !== 'idle' && `is-${state}`,
        className,
      )}
    >
      <span className="craft-progress-bar" aria-hidden="true">
        <i />
      </span>
      <span className="craft-progress-label">{children}</span>
      <span className="craft-progress-status" aria-hidden={state === 'idle'}>
        {state === 'done' ? (
          <>
            <Glyph name="check" size={15} strokeWidth={2.2} className="craft-progress-check" />
            {doneLabel}
          </>
        ) : (
          workingLabel
        )}
      </span>
      <span className="sr-only" role="status">
        {state === 'working' ? workingLabel : state === 'done' ? doneLabel : ''}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------ liquid heart */

/** A heart that fills from the bottom like liquid when it turns on, with a
 *  wave on the surface, and drains back down when it turns off. */
export function LiquidHeart({ filled, size = 17 }: { filled: boolean; size?: number }) {
  const clip = useId().replace(/:/g, '');
  /* Only splash after a real change, never on first paint. */
  const [changed, setChanged] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setChanged((n) => n + 1);
  }, [filled]);

  const HEART =
    'M12 20.6s-7.6-4.6-9.3-9.4C1.6 8 3.6 4.6 7 4.6c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.4 0 5.4 3.4 4.3 6.6-1.7 4.8-9.3 9.4-9.3 9.4z';

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className={cx(
        'craft-heart',
        filled && 'is-filled',
        changed > 0 && (filled ? 'is-rise is-pop' : 'is-drain'),
      )}
      /* A fresh element per change, so the waves and the pop start over. */
      key={changed}
    >
      <defs>
        <clipPath id={`h${clip}`}>
          <path d={HEART} />
        </clipPath>
      </defs>
      <g clipPath={`url(#h${clip})`}>
        <g className="craft-heart-liquid">
          {/* Two waves, twice the heart's width, sliding sideways while the
              level rises: the surface looks like it is sloshing. */}
          <path
            className="craft-heart-wave craft-heart-wave-back"
            d="M-24 6 q6 -3 12 0 t12 0 t12 0 t12 0 t12 0 V30 H-24z"
          />
          <path
            className="craft-heart-wave"
            d="M-24 6.5 q6 3 12 0 t12 0 t12 0 t12 0 t12 0 V30 H-24z"
          />
        </g>
      </g>
      <path d={HEART} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/* --------------------------------------------------------- skeleton handoff */

/**
 * Hands the loading skeleton over to the screen that replaces it.
 *
 * When a screen's code had to load, the skeleton was on screen; instead of the
 * real page snapping in under it, a ghost of the skeleton stays on top for a
 * moment and dissolves upward while the page rises into place. On a warm
 * navigation no skeleton painted, so nothing animates.
 */
export function SkeletonHandoff({ children }: { children: ReactNode }) {
  const [ghost, setGhost] = useState(false);
  /* Decided at commit, not during render: a render can be thrown away while
     the screen is still loading, and the skeleton flag must only be read once
     the screen has really replaced it. A layout effect re-renders before the
     browser paints, so the page never shows a frame without its fade. */
  useLayoutEffect(() => {
    if (!takeSkeleton()) return;
    setGhost(true);
    /* A timer rather than animationend: a hidden tab runs no animations, and
       the ghost must still go away. */
    const t = window.setTimeout(() => setGhost(false), 520);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className={cx('craft-handoff', ghost && 'is-handoff')}>
      <div className="craft-handoff-page">{children}</div>
      {ghost && (
        <div className="craft-handoff-ghost screen-skeleton" aria-hidden="true">
          <div className="skeleton-line skeleton-short" />
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line" />
          <div className="skeleton-cards">
            <div />
            <div />
            <div />
          </div>
        </div>
      )}
    </div>
  );
}
