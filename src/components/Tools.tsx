/* The two things the real ACT gives you that this app did not.
 *
 * A calculator is permitted on the Math section — practising without one
 * trains a habit you cannot use on the day — and scratch paper is permitted on
 * all of them. The student's own words in the review were "no notes/scratch
 * space for math work" and "no calculator, and the real ACT allows one".
 *
 * They live together in one dock so they cost one fixed control rather than
 * two, and the dock is deliberately draggable-free and corner-anchored: a
 * floating window that can be moved is a window that can be lost behind a
 * modal, and this has to be reachable mid-question every time.
 *
 * The scratch pad persists per session, not per question. Working through a
 * geometry problem across two screens is normal, and wiping the pad on
 * `Next question` would be actively hostile.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { readRaw, writeRaw } from '@/lib/storage';
import { cx } from '@/lib/utils';
import { Glyph } from './Icon';

const SCRATCH_KEY = 'act-command:scratch';

/* ------------------------------------------------------------- calculator */

/* A four-function calculator with the operations the ACT Math section
   actually needs, and nothing else.
 *
 * Deliberately not a scientific calculator and deliberately not an expression
 * parser. The real exam permits a specific list of models; a grapher with a
 * solver would let a student practise a technique they will not have on the
 * day, which is worse than having no calculator at all. Square root, square,
 * percent and sign flip are on every permitted model.
 *
 * The arithmetic runs on the accumulator pattern rather than `eval` or a
 * parser: `pending` holds the left operand and the operator, and pressing a
 * new operator resolves the previous one first, which is how a physical
 * calculator chains `2 + 3 × 4` into 20. That is the behaviour a student's
 * hardware will have. */

type Op = '+' | '−' | '×' | '÷';

function applyOp(a: number, b: number, op: Op): number {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? NaN : a / b;
  }
}

/** Trim floating-point noise without lying about the value. */
function display(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  const rounded = Number(value.toPrecision(12));
  if (Math.abs(rounded) >= 1e12 || (rounded !== 0 && Math.abs(rounded) < 1e-9)) {
    return rounded.toExponential(6).replace('e', ' e');
  }
  return String(rounded);
}

function Calculator() {
  const [entry, setEntry] = useState('0');
  /** True while `entry` is a result rather than something being typed. */
  const [settled, setSettled] = useState(true);
  const [pending, setPending] = useState<{ value: number; op: Op } | null>(null);

  const pushDigit = useCallback(
    (digit: string) => {
      setEntry((prev) => {
        if (settled) return digit === '.' ? '0.' : digit;
        if (digit === '.' && prev.includes('.')) return prev;
        if (prev === '0' && digit !== '.') return digit;
        // A calculator that lets you type forever is a calculator you can break.
        return prev.length >= 14 ? prev : prev + digit;
      });
      setSettled(false);
    },
    [settled],
  );

  const chooseOp = useCallback(
    (op: Op) => {
      const current = Number(entry);
      setPending((prev) => {
        if (prev && !settled) {
          const result = applyOp(prev.value, current, prev.op);
          setEntry(display(result));
          return { value: result, op };
        }
        return { value: current, op };
      });
      setSettled(true);
    },
    [entry, settled],
  );

  const equals = useCallback(() => {
    if (!pending) return;
    const result = applyOp(pending.value, Number(entry), pending.op);
    setEntry(display(result));
    setPending(null);
    setSettled(true);
  }, [entry, pending]);

  const unary = useCallback((fn: (n: number) => number) => {
    setEntry((prev) => display(fn(Number(prev))));
    setSettled(true);
  }, []);

  const clear = useCallback(() => {
    setEntry('0');
    setPending(null);
    setSettled(true);
  }, []);

  /* Type into it. Anyone reaching for a calculator mid-question has their
     hands on the keyboard already, and hunting for the ÷ button with a mouse
     is slower than the mental arithmetic it replaces. */
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const k = e.key;
      if (/^[0-9.]$/.test(k)) {
        e.preventDefault();
        pushDigit(k);
        return;
      }
      if (k === '+') {
        e.preventDefault();
        chooseOp('+');
        return;
      }
      if (k === '-') {
        e.preventDefault();
        chooseOp('−');
        return;
      }
      if (k === '*' || k === 'x') {
        e.preventDefault();
        chooseOp('×');
        return;
      }
      if (k === '/') {
        e.preventDefault();
        chooseOp('÷');
        return;
      }
      if (k === 'Enter' || k === '=') {
        e.preventDefault();
        equals();
        return;
      }
      if (k === 'Escape' || k === 'c') {
        e.preventDefault();
        clear();
        return;
      }
      if (k === 'Backspace') {
        e.preventDefault();
        setEntry((prev) => (settled || prev.length <= 1 ? '0' : prev.slice(0, -1)));
        setSettled(false);
      }
    },
    [pushDigit, chooseOp, equals, clear, settled],
  );

  const key = (label: string, onClick: () => void, variant?: 'op' | 'wide' | 'accent') => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={cx(
        'rounded-lg border-2 py-2.5 font-display text-[15px] font-semibold transition-colors',
        variant === 'op' && 'border-gold-deep bg-leather-800 text-gold hover:bg-leather-750',
        variant === 'accent' && 'border-gilt bg-gilt text-[#2a2000] hover:brightness-110',
        variant === 'wide' &&
          'col-span-2 border-leather-700 bg-leather-800 text-parchment-dim hover:border-gold-deep',
        !variant && 'border-leather-700 bg-leather-850 text-parchment hover:border-gold-deep',
      )}
    >
      {label}
    </button>
  );

  return (
    <div
      onKeyDown={onKeyDown}
      role="application"
      aria-label="Calculator"
      tabIndex={0}
      className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      <output
        className="mb-2.5 block w-full overflow-hidden text-ellipsis rounded-lg border-2 border-leather-700
                   bg-leather-950 px-3 py-3 text-right font-display text-[26px] leading-none text-gold"
        aria-live="polite"
      >
        {entry}
      </output>
      <div className="grid grid-cols-4 gap-1.5">
        {key('C', clear, 'wide')}
        {key('√', () => unary(Math.sqrt), 'op')}
        {key('÷', () => chooseOp('÷'), 'op')}

        {key('7', () => pushDigit('7'))}
        {key('8', () => pushDigit('8'))}
        {key('9', () => pushDigit('9'))}
        {key('×', () => chooseOp('×'), 'op')}

        {key('4', () => pushDigit('4'))}
        {key('5', () => pushDigit('5'))}
        {key('6', () => pushDigit('6'))}
        {key('−', () => chooseOp('−'), 'op')}

        {key('1', () => pushDigit('1'))}
        {key('2', () => pushDigit('2'))}
        {key('3', () => pushDigit('3'))}
        {key('+', () => chooseOp('+'), 'op')}

        {key('±', () => unary((n) => -n))}
        {key('0', () => pushDigit('0'))}
        {key('.', () => pushDigit('.'))}
        {key('=', equals, 'accent')}

        {key('x²', () => unary((n) => n * n), 'wide')}
        {key('%', () => unary((n) => n / 100), 'wide')}
      </div>
      <p className="mt-2.5 font-read text-[11.5px] leading-snug text-ink-faint">
        Four functions plus root, square and percent — the same set every ACT-permitted model has.
        Your keyboard works too.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------- scratchpad */

export function Scratchpad({
  fill = false,
}: {
  /** Grow the paper to the height it is given (the phone sheet) instead of a
      fixed eleven rows, so Clear is never pushed below the sheet's edge. */
  fill?: boolean;
}) {
  const [text, setText] = useState(() => readRaw(SCRATCH_KEY) ?? '');
  const latest = useRef(text);
  const saved = useRef(text);

  /* Written on a debounce rather than on every keystroke. A student working
     out a long division writes fast, and `storage.ts` has to serialise and
     re-enter localStorage on each one. */
  useEffect(() => {
    latest.current = text;
    const id = window.setTimeout(() => {
      writeRaw(SCRATCH_KEY, text);
      saved.current = text;
    }, 400);
    return () => window.clearTimeout(id);
  }, [text]);

  /* …but the debounce used to be the only write. Closing the paper, switching
     to the calculator, moving to the next section or finishing the drill
     within 400ms of the last keystroke unmounted this component, cancelled
     the pending write, and the last few characters — or a Clear — were gone
     the next time the paper opened. Whatever has not been saved is saved on
     the way out. */
  useEffect(
    () => () => {
      if (latest.current !== saved.current) writeRaw(SCRATCH_KEY, latest.current);
    },
    [],
  );

  return (
    <div className={cx(fill && 'flex h-full min-h-0 flex-col')}>
      {/* The panel's own header already says "Scratch paper"; a second,
          visible label right under it read as a stutter. Kept for screen
          readers, which announce the textarea by it. */}
      <label htmlFor="scratch-paper" className="sr-only">
        Scratch paper
      </label>
      <textarea
        id="scratch-paper"
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
        rows={fill ? 4 : 11}
        placeholder={'Work it out here.\n\n2x + 6 = 18\n2x = 12\nx = 6'}
        className={cx(
          `w-full resize-none rounded-lg border-2 border-paper-edge bg-paper px-3.5 py-3
           font-mono text-base leading-relaxed text-ink sm:text-[13.5px]
           placeholder:text-ink-soft focus:border-gold-deep`,
          fill && 'min-h-[6rem] flex-1',
        )}
      />
      <div className="mt-2 flex flex-none items-center justify-between gap-3">
        <p className="font-read text-[11.5px] text-ink-faint">
          Kept until you clear it, across every question.
        </p>
        <button
          type="button"
          onClick={() => {
            setText('');
            writeRaw(SCRATCH_KEY, '');
            saved.current = '';
          }}
          className="flex-none font-script text-[11px] uppercase tracking-[0.14em] text-ink-faint transition-colors hover:text-gold"
        >
          Clear
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- the dock */

type Tool = 'calculator' | 'scratch';

/* Below `sm` the inline panel becomes a bottom sheet. Hanging off the header,
   it spanned the card and dropped straight over the question and all four
   choices on a 375px phone — the calculator was usable only by guessing what
   it was covering. Kept in sync with Tailwind's `sm` (640px). */
const SHEET_QUERY = '(max-width: 639.98px)';

function useSheetLayout() {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.(SHEET_QUERY).matches,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia(SHEET_QUERY);
    const sync = () => setNarrow(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return narrow;
}

/* How far the on-screen keyboard has pushed into the bottom of the screen,
   and how much visible height is left above it, while `active`. `null` when
   no keyboard is up (or the browser has no visualViewport to ask). */
function useKeyboardInset(active: boolean) {
  const [inset, setInset] = useState<{ bottom: number; height: number } | null>(null);
  useEffect(() => {
    const vv = typeof window === 'undefined' ? undefined : window.visualViewport;
    if (!active || !vv) return;
    const sync = () => {
      const bottom = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
      /* Under ~80px is browser chrome sliding about, not a keyboard. */
      setInset(bottom > 80 ? { bottom: Math.round(bottom), height: vv.height } : null);
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, [active]);
  return active ? inset : null;
}

/**
 * The tools the real exam permits, as two labelled controls.
 *
 * They used to float in the bottom-right corner as two unlabelled icons —
 * defect #8 in the redesign plan, and a fair one: a floating glyph over the
 * answers is a thing you have to decode and then dismiss. They now sit in the
 * runner's header, next to the clock, where a control that belongs to the
 * session belongs, and they carry their names at `sm` and up.
 *
 * `placement="corner"` keeps the old fixed dock for anything that has no
 * header to put them in.
 *
 * Open state is local: a student who closes the calculator on question 4 and
 * wants it again on question 9 is one tap away either time, and remembering it
 * across a session would leave it covering the answers for everyone who does
 * not.
 */
export function ToolDock({
  mathHint = false,
  placement = 'corner',
}: {
  mathHint?: boolean;
  placement?: 'corner' | 'inline';
}) {
  const [open, setOpen] = useState<Tool | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const inline = placement === 'inline';
  const sheet = useSheetLayout() && inline;
  const keyboard = useKeyboardInset(!!open && sheet);

  /* Deliberately **not** `useDialogFocus`.
   *
   * That hook marks every sibling inert and traps Tab, which is right for the
   * story overlay and wrong here in a way that defeats the whole tool: a
   * calculator exists to be used *while reading the question*, and inerting
   * the page hides the question from a screen reader and puts it out of tab
   * reach the moment the calculator opens. `aria-modal="false"` on the panel
   * says as much; a trap would have made that attribute a lie.
   *
   * So: move focus in on open so a keyboard user is not left behind, put it
   * back on close, and leave the rest of the page entirely alone. Tab walks
   * out of the panel and into the choices, which is the correct behaviour for
   * a non-modal tool. */
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    /* The calculator's key handler sits on its own element, and key events
       bubble up, never down — focusing the panel left "your keyboard works
       too" untrue until a button had been clicked. */
    /* Scratch paper takes the caret straight away on a desktop, so you can
       open it and write; before, focus landed on the panel and the first
       keystrokes went nowhere until you clicked into the paper. Not on the
       phone sheet, where focusing the textarea would throw the on-screen
       keyboard over the question the moment the sheet opened. */
    const focusIn = () =>
      (
        panelRef.current?.querySelector<HTMLElement>(
          inline && window.matchMedia?.(SHEET_QUERY).matches
            ? '[role="application"]'
            : '[role="application"], textarea',
        ) ?? panelRef.current
      )?.focus({ preventScroll: true });
    const raf = window.requestAnimationFrame(focusIn);
    const fallback = window.setTimeout(focusIn, 120);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(fallback);
      window.removeEventListener('keydown', onKey);
      openerRef.current?.focus?.({ preventScroll: true });
    };
  }, [open, inline]);

  /* A sheet over the bottom of the screen has to leave the page able to
     scroll the last choice up above it, or the sheet just moves the problem
     down: the question is visible, answer D is not. So the page gets bottom
     padding equal to the sheet's height while it is open, re-measured as the
     sheet changes between calculator and scratch paper. */
  useEffect(() => {
    const el = panelRef.current;
    if (!open || !sheet || !el) return;
    const body = document.body;
    const before = body.style.paddingBottom;
    const fit = () => {
      body.style.paddingBottom = `${el.offsetHeight}px`;
    };
    fit();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    watch?.observe(el);
    return () => {
      watch?.disconnect();
      body.style.paddingBottom = before;
    };
  }, [open, sheet]);

  const content = open === 'calculator' ? <Calculator /> : <Scratchpad fill={sheet} />;

  const panel = open && (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={open === 'calculator' ? 'Calculator' : 'Scratch paper'}
      tabIndex={-1}
      className={cx(
        'panel pointer-events-auto animate-riseIn p-4 shadow-floating',
        /* Inline, the panel hangs off the header it was opened from and has to
           clear the content beneath it; cornered, it stacks above the buttons
           in the dock's own flex column. */
        !sheet && 'w-[min(20rem,calc(100vw-2rem))]',
        /* Opaque here: the header it hangs from blurs what is behind it, and
           that blur is the edge of what this panel can blur, so at 90% the
           question text showed through the paper. */
        inline && !sheet && 'absolute right-0 top-[calc(100%+0.6rem)] z-50 bg-leather-850',
        /* The phone sheet: full width, at most 45% of the screen, with the
           header pinned and only the tool scrolling beneath it so Close never
           scrolls out of reach. */
        sheet && 'fixed inset-x-0 bottom-0 z-[90] flex max-h-[45vh] flex-col rounded-b-none',
        /* Scratch paper gets the sheet's full height, so the paper is a
           useful size and its Clear button sits inside the sheet rather than
           below a fixed eleven-row box that ran past the 45% limit. */
        sheet && open === 'scratch' && 'h-[45vh]',
      )}
      style={
        sheet
          ? {
              paddingBottom: keyboard ? '0.75rem' : 'max(1rem, env(safe-area-inset-bottom))',
              /* Lift the sheet above the on-screen keyboard. Phones overlay
                 the keyboard on the page rather than shrinking it, so a sheet
                 pinned to the bottom sat behind the keyboard while you typed
                 on it — you could not see what you were writing. */
              ...(keyboard
                ? {
                    bottom: `${keyboard.bottom}px`,
                    height: `${Math.round(keyboard.height * 0.6)}px`,
                    maxHeight: `${Math.round(keyboard.height * 0.6)}px`,
                  }
                : {}),
            }
          : undefined
      }
    >
      <div className="mb-3 flex flex-none items-center justify-between">
        <span className="font-script text-[11px] uppercase tracking-[0.16em] text-gold">
          {open === 'calculator' ? 'Calculator' : 'Scratch paper'}
        </span>
        <button
          type="button"
          onClick={() => setOpen(null)}
          className={cx(
            'hud-icon h-7 w-7 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11',
            sheet && 'h-11 w-11',
          )}
          aria-label="Close"
        >
          <Glyph name="cross" size={14} />
        </button>
      </div>
      {sheet ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{content}</div>
      ) : (
        content
      )}
    </div>
  );

  const buttons = (
    <>
      <DockButton
        label="Scratch paper"
        short="Scratch"
        icon="pencil"
        inline={inline}
        active={open === 'scratch'}
        onClick={() => setOpen((v) => (v === 'scratch' ? null : 'scratch'))}
      />
      <DockButton
        label="Calculator"
        short="Calculator"
        icon="calculator"
        inline={inline}
        active={open === 'calculator'}
        onClick={() => setOpen((v) => (v === 'calculator' ? null : 'calculator'))}
        /* On Math, the calculator is the one the real exam permits, so it is
           worth pointing at the first time somebody lands on the section. */
        hint={mathHint && !open}
      />
    </>
  );

  if (inline) {
    return (
      <div className="flex gap-2 sm:relative">
        {buttons}
        {/* The sheet is portalled to <body>. The runner sits inside App's
            shake stage, and while a shake runs that element carries a
            transform, which makes it the containing block for anything
            `position: fixed` inside it — the sheet would leap to the bottom
            of the stage for the length of every wrong-answer shake. */}
        {sheet && panel ? createPortal(panel, document.body) : panel}
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none fixed bottom-0 right-0 z-[80] flex flex-col items-end gap-2 p-4"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      {panel}
      <div className="pointer-events-auto flex gap-2">{buttons}</div>
    </div>
  );
}

/* Labelled from `sm` up, icon-only below it. A tooltip was the obvious answer
   and the wrong one: the only viewport narrow enough to need it is the one
   with no pointer to hover with, so the label would have been invisible
   exactly where the button is hardest to guess. The name itself is cheaper. */
function DockButton({
  label,
  short,
  icon,
  active,
  onClick,
  hint,
  inline,
}: {
  label: string;
  short: string;
  icon: 'pencil' | 'calculator';
  active: boolean;
  onClick: () => void;
  hint?: boolean;
  inline?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={cx(
        'flex h-11 items-center justify-center gap-2 rounded-xl border-2 font-script text-[11px] uppercase tracking-[0.14em] shadow-card backdrop-blur transition-colors duration-quick ease-out',
        inline ? 'w-11 sm:w-auto sm:px-3.5' : 'w-11',
        active
          ? 'border-gilt bg-gilt text-[#2a2000]'
          : 'border-leather-700 bg-leather-950/90 text-parchment-dim hover:border-gold-deep hover:text-gold',
        hint && 'animate-questPulse',
      )}
    >
      <Glyph name={icon} size={19} />
      {inline && <span className="hidden sm:inline">{short}</span>}
    </button>
  );
}
