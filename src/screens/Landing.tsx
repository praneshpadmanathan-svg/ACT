/* The landing page.

   Keeps the shape that worked — pixel-art hero, promise, features, steps,
   closing CTA — but rebuilt in the fantasy register with real typography and
   spacing, and with numbers pulled from the content library rather than
   hardcoded copy that can drift out of date.

   Everything below the hero sits on a veil: a semi-transparent slab that lets
   the page's warm texture through but gives the type a surface to sit on.
   Before that, body copy floated directly on a dark expanse, and the sections
   with no card at all — the feature list especially — were the hardest thing
   on the page to read. */

import { MapScroll } from '@/components/MapScroll';
import { Landscape } from '@/components/Landscape';
import { RankShowcase } from '@/components/RankShowcase';
import { lazy, Suspense, useRef, type CSSProperties, type ReactNode } from 'react';
import { Scrub, useScrub, prefersReducedMotion } from '@/lib/scrub';
import '@/landing-scroll.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/plus-jakarta-sans';

/* Three narrow imports rather than one from `@/content`. This is the only
   screen the app does not load lazily — it is the front door — so anything it
   touches is in the first paint, and it quotes the library's totals in prose.
   Reading those totals off the barrel meant downloading 738 kB of question
   bank to render a sentence about how many questions there are. */
import { PATH_BY_ID } from '@/content/zones';
import { LIBRARY_STATS } from '@/content/stats';
import { hrefFor, useNavigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import { landmarksCleared } from '@/lib/progress';
import { sfx } from '@/lib/sfx';
import { cx } from '@/lib/utils';
import { Button, Eyebrow } from '@/components/ui';
import { Glyph } from '@/components/Icon';
import { NavGlyph, type GlyphName } from '@/components/NavGlyph';
import { REGION_ORDER } from '@/content/regionFlavor';
import { Art } from '@/components/Art';
import { NearViewport } from '@/components/NearViewport';
import { CONTACT } from '@/lib/contact';
import { OPERATOR_LINE } from '@/lib/business';
/* The one thing on this page that genuinely needs the question bank, and the
   only reason the bank would be on the critical path. It sits four screens
   down, so it is fetched separately — and, per `NearViewport`, not until
   someone is on their way to it. */
const TryQuestion = lazy(() =>
  import('@/components/TryQuestion').then((m) => ({ default: m.TryQuestion })),
);

/* ------------------------------------------------------------- highlighting

   Body copy stays calm parchment. Only the load-bearing word takes colour, and
   the colour means something: region hues for the four roads, gold for what you
   earn, red for what the test costs you. Every one of these is a text-safe
   variant measured at 6:1 or better against the veil — the raw region fills are
   mixed for the painted map and several fail as type. */

type Tone = 'gold' | 'cream' | 'woods' | 'sea' | 'sand' | 'blood';

const TONE: Record<Tone, string> = {
  gold: 'text-gold-light',
  cream: 'text-parchment-light',
  woods: 'text-woods-text',
  sea: 'text-cliffs-text',
  sand: 'text-desert-text',
  blood: 'text-blood-text',
};

function Hl({ tone = 'gold', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('hl', TONE[tone])}>{children}</span>;
}

/* Region hues, lifted for type. The raw map colours are used for each card's
   top edge — as *text* the canyon rust measured 4.60:1, which passes but is the
   tightest thing on the page. These are the same hues one step brighter.

   They used to be written out as hex here, which meant they stayed at their
   dark-theme values on the light theme and bottomed out at 1.37:1. Three of
   the four were byte-identical to `--c-*-text` tokens that already invert;
   the fourth had no token, which is presumably why the set was hand-written
   in the first place. `--c-village-text` now exists for it. */

/* A rule broken by a diamond, under every section heading. */
function Ornament() {
  return (
    <div className="orn my-6" aria-hidden="true">
      <Glyph name="spark" size={11} className="text-gold" />
    </div>
  );
}

/* A heading, its ornament, and one line of intro on a thin veil. It rises
   into place as it comes up the screen, the heading first and the line under
   it a beat later. */
function SectionIntro({ title, lead }: { title: ReactNode; lead: ReactNode }) {
  return (
    <Scrub className="sx-intro-block mb-11 text-center">
      <h2 className="heading text-balance text-[clamp(1.5rem,3.2vw,2rem)] text-parchment-light">
        {title}
      </h2>
      <Ornament />
      <p
        className="veil-thin mx-auto max-w-xl px-5 py-3 font-read text-[15.5px]
                   leading-relaxed text-parchment-dim"
      >
        {lead}
      </p>
    </Scrub>
  );
}

/* ------------------------------------------------------------------- content */

const FEATURES: { id: string; glyph: GlyphName; title: ReactNode; detail: ReactNode }[] = [
  {
    id: 'regions',
    glyph: 'map',
    title: 'Four regions to cross',
    detail: (
      <>
        English, Reading, Math and Science, each a road of <Hl tone="cream">skill landmarks</Hl>{' '}
        across a painted world. <Hl tone="gold">Nothing unlocks by accident.</Hl>
      </>
    ),
  },
  {
    id: 'questions',
    glyph: 'sword',
    title: (
      <>
        <Hl>{LIBRARY_STATS.totalQuestions.toLocaleString()}</Hl> questions, every one explained
      </>
    ),
    detail: (
      <>
        Know why the right answer is <Hl tone="woods">right</Hl> — and, in every drill, exactly why
        each of the other three is <Hl tone="blood">wrong</Hl>.
      </>
    ),
  },
  {
    id: 'lessons',
    glyph: 'book',
    title: (
      <>
        <Hl>{LIBRARY_STATS.notePages}</Hl> pages in the Library
      </>
    ),
    detail: (
      <>
        Short pages that teach <Hl tone="cream">one idea at a time</Hl>: the rule, a worked example,
        and the <Hl tone="blood">trap</Hl> that costs people points.
      </>
    ),
  },
  {
    id: 'guide',
    glyph: 'star',
    title: 'A guide who knows the road',
    detail: (
      <>
        <Hl tone="sea">Wizzy</Hl> points you at the next landmark, and tells you what it will teach{' '}
        <Hl tone="cream">before</Hl> you commit.
      </>
    ),
  },
  {
    id: 'review',
    glyph: 'hourglass',
    title: 'Misses come back',
    detail: (
      <>
        Anything you get wrong <Hl tone="sand">keeps coming back</Hl>, at longer gaps each time you
        get it right, until you genuinely own it.
      </>
    ),
  },
  {
    id: 'summit',
    glyph: 'crown',
    title: 'Timed practice measures you',
    detail: (
      <>
        A shorter, <Hl tone="cream">timed</Hl> practice test and a scored report that{' '}
        <Hl>names the topics</Hl> costing you points.
      </>
    ),
  },
];

const STEPS: { n: string; title: string; detail: ReactNode }[] = [
  {
    n: '1',
    title: 'Learn',
    detail: (
      <>
        A short lesson teaches <Hl tone="cream">one skill</Hl> at one landmark.
      </>
    ),
  },
  {
    n: '2',
    title: 'Prove it',
    detail: (
      <>
        Get <Hl tone="woods">5 of 6</Hl> on the quiz to open the next landmark.
      </>
    ),
  },
  {
    n: '3',
    title: 'Climb',
    detail: (
      <>
        Earn <Hl>XP</Hl>, rise through seven ranks, and reach the <Hl tone="cream">Summit</Hl>.
      </>
    ),
  },
];

/* ---------------------------------------------------------------------- page */

export function Landing() {
  const navigate = useNavigate();
  const { continueAsGuest, progress, hasStarted, playerName, isGuest, signOut } = useStore();

  /* "Have you been here before", not "have you scored any points".

     This used to be `progress.xp > 0`, which is a different question and gets
     the worst case wrong. Someone who has finished onboarding, picked a hero,
     had the realm explained to them and set out — but has not yet answered a
     question — has no XP. They came back the next day and the front door
     greeted them as a total stranger: the sales pitch, "Enter the realm", "I
     have an account". Their own account. Their own world, one click away,
     behind a button that offered to start them a new one.

     Having started and having a profile is what actually distinguishes a
     returning player from a visitor, and neither of them can be true by
     accident. */
  const returning = (hasStarted || !isGuest) && Boolean(progress.profile);

  /* Counted from the same content the map counts, so the greeting cannot
     claim a total the world does not have. */
  const cleared = landmarksCleared(progress);
  const totalLandmarks = REGION_ORDER.reduce((n, id) => n + (PATH_BY_ID[id]?.nodes.length ?? 0), 0);

  /* The hero's copy fades out as you scroll into the pin; once it has gone it
     must stop taking clicks too, or the invisible buttons sit over the line
     that replaced them. */
  const heroRef = useScrub<HTMLElement>('pin', (p, el) => {
    el.toggleAttribute('data-gone', p > 0.4);
  });

  /* The question count runs up from zero across the first half of its pin.
     Written straight to the DOM, so scrolling never re-renders the page. */
  const countRef = useRef<HTMLSpanElement | null>(null);
  const countUp = (p: number) => {
    const el = countRef.current;
    if (!el) return;
    const t = Math.min(1, Math.max(0, (p - 0.04) / 0.42));
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(LIBRARY_STATS.totalQuestions * eased).toLocaleString();
  };

  /* The features slide sideways on a desktop. The section's own `--p` is
     taken by its pin, so the sideways distance gets a name of its own. */
  const slideFeatures = (p: number, el: HTMLElement) => {
    el.style.setProperty('--hx', p.toFixed(4));
  };

  const jumpToQuestion = () => {
    const sample = document.getElementById('try-question');
    sample?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
    sample?.focus({ preventScroll: true });
  };

  const begin = () => {
    sfx.achieve();
    if (!hasStarted) continueAsGuest();
    navigate({ name: progress.profile ? 'home' : 'onboarding' });
  };

  /* Fetch the screen you are about to land on while you are still deciding to
     land on it. Both destinations are lazy chunks, so without this the first
     thing anyone sees after "Enter the realm" is the loading screen — the one
     moment on the whole site where the app should look instant. A hover or a
     focus is several hundred milliseconds of warning and the chunk is 7 kB.

     Deliberately fire-and-forget: it is a cache warm, and a failed prefetch
     must not become a visible error on a button that has not been pressed. */
  const warm = () => {
    if (progress.profile) void import('@/screens/Home').catch(() => {});
    else void import('@/screens/Onboarding').catch(() => {});
  };

  return (
    <div className="min-h-dvh premium-landing">
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="shell flex h-16 items-center">
          <span className="flex items-center gap-2 font-heading text-[16px] font-semibold tracking-wide text-parchment">
            <Glyph name="spark" size={15} className="text-gold" />
            ACT Command
          </span>
          <div className="ml-auto flex items-center gap-2">
            <a
              href={hrefFor({ name: 'faq' })}
              onClick={() => sfx.select()}
              className="mr-1 hidden font-read text-[13.5px] text-parchment-dim underline-offset-4 transition-colors hover:text-parchment hover:underline sm:inline"
            >
              What is this?
            </a>
            {/* The header says which of three people you are. It used to show
                "Sign in" beside "Continue" to everyone who had been here before,
                so a guest read "Continue" as proof they were logged in, and a
                logged-in player was offered a sign-in to the account they were
                already in. */}
            {!isGuest ? (
              <>
                <span className="mr-1 hidden max-w-[12rem] truncate font-read text-[13px] text-parchment-dim sm:inline">
                  Logged in as <b className="text-parchment">{playerName}</b>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    sfx.select();
                    void signOut();
                  }}
                >
                  Log out
                </button>
                <Button variant="primary" size="sm" onClick={() => navigate({ name: 'home' })}>
                  Open my camp
                </Button>
              </>
            ) : (
              <>
                <a
                  className="btn btn-ghost btn-sm"
                  href={hrefFor({ name: 'auth', mode: 'signin' })}
                  onClick={() => sfx.select()}
                >
                  Log in
                </a>
                {returning ? (
                  <Button variant="primary" size="sm" onClick={() => navigate({ name: 'home' })}>
                    Play as guest
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={begin}>
                    Start free
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* ------------------------------------------------------- act I — arrival

          Pinned for a screen and a bit. The painting pushes in and darkens
          while the title lifts away, and the promise takes its place in the
          middle of the screen, one line at a time. */}
      <section ref={heroRef} className="sx-hero" aria-label="ACT Command">
        <div className="sx-sticky">
          <Landscape />
          <div className="sx-hero-shade" aria-hidden="true" />

          <div className="hero-type-block sx-hero-copy sx-wide relative z-10 text-center">
            {/* Two different people arrive at this door: a stranger who needs
                to be told what this is, and a returning player who needs one
                thing, back in. Only the lines that speak to you change. */}
            <Eyebrow className="hero-type sx-intro mb-5 text-parchment-light">
              {!returning
                ? 'The 2025+ Enhanced ACT'
                : isGuest
                  ? 'Playing as a guest on this browser'
                  : 'The road is where you left it'}
            </Eyebrow>

            <h1 className="heading hero-type text-[clamp(2.4rem,7vw,4.4rem)] leading-[1.1] text-parchment-light">
              <span className="sx-intro block" style={{ '--i': 1 } as CSSProperties}>
                {returning ? 'Welcome back,' : 'Your climb to 36'}
              </span>
              <span
                className="sx-intro mt-1 block text-gold-bright"
                style={{ '--i': 2 } as CSSProperties}
              >
                {returning ? `${playerName}.` : 'starts here.'}
              </span>
            </h1>

            <p
              className="hero-type sx-intro mx-auto mt-6 max-w-2xl font-read text-[clamp(1.05rem,2vw,1.3rem)] leading-relaxed text-parchment-dim"
              style={{ '--i': 3 } as CSSProperties}
            >
              {returning ? (
                <>
                  <Hl>{cleared}</Hl> of <Hl tone="cream">{totalLandmarks}</Hl> landmarks taken, and{' '}
                  <Hl tone="cream">the Grey has not moved since you left</Hl>. Pick up where you
                  stopped.
                </>
              ) : (
                <>
                  Cross <Hl tone="cream">four regions</Hl>, master every skill the test asks for,
                  and work <Hl>{LIBRARY_STATS.totalQuestions.toLocaleString()}</Hl> practice
                  questions where <Hl tone="cream">every answer is explained</Hl>.
                </>
              )}
            </p>

            <div
              className="sx-intro mt-9 flex flex-wrap items-center justify-center gap-3"
              style={{ '--i': 4 } as CSSProperties}
            >
              {returning ? (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    trailing
                    onClick={() => navigate({ name: 'home' })}
                  >
                    {isGuest ? 'Keep playing as guest' : 'Continue your quest'}
                  </Button>
                  {isGuest ? (
                    <a
                      className="btn btn-ghost btn-lg"
                      href={hrefFor({ name: 'auth', mode: 'signin' })}
                      onClick={() => sfx.select()}
                    >
                      Log in instead
                    </a>
                  ) : (
                    <a
                      className="btn btn-ghost btn-lg"
                      href={hrefFor({ name: 'path' })}
                      onClick={() => sfx.select()}
                    >
                      Open Study
                    </a>
                  )}
                  {isGuest && (
                    <p className="hero-type w-full font-read text-[14px] text-parchment-dim">
                      You are not logged in, so this progress lives only in this browser.{' '}
                      <a
                        href={hrefFor({ name: 'auth', mode: 'signup' })}
                        onClick={() => sfx.select()}
                        className="font-semibold text-parchment underline underline-offset-4"
                      >
                        Create a free account
                      </a>{' '}
                      to keep it.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    trailing
                    onClick={begin}
                    onPointerEnter={warm}
                    onFocus={warm}
                  >
                    Start free ACT practice
                  </Button>
                  <Button size="lg" onClick={jumpToQuestion}>
                    Try a question first
                  </Button>
                </>
              )}
            </div>

            <p
              className="hero-type sx-intro mt-9 font-script text-[12px] uppercase leading-[1.8] tracking-[0.1em] text-parchment"
              style={{ '--i': 5 } as CSSProperties}
            >
              Every{' '}answer{' '}explained · Free · No{' '}account{' '}needed
            </p>
          </div>

          {/* What takes the title's place as the painting pushes in. */}
          <div className="sx-hero-second sx-wide" aria-hidden="true">
            <p className="heading hero-type text-[clamp(2.1rem,6.4vw,4.4rem)] leading-[1.12] text-parchment-light">
              <span className="sx-w block" style={{ '--i': 0 } as CSSProperties}>
                Four regions.
              </span>
              <span className="sx-w block" style={{ '--i': 1 } as CSSProperties}>
                One road.
              </span>
              <span className="sx-w block text-gold-bright" style={{ '--i': 2 } as CSSProperties}>
                Every answer explained.
              </span>
            </p>
          </div>

          <p
            className="sx-cue hero-type font-script text-[11px] uppercase tracking-[0.24em] text-parchment"
            aria-hidden="true"
          >
            Scroll
            <span className="sx-cue-line" />
          </p>
        </div>
      </section>

      {/* --------------------------------------------------- act II — the claim

          One number, the size of the claim it is making. Pinned: the count
          runs up from zero as it shrinks into place, then the line under it
          and the three smaller numbers rise in, while the four region
          paintings drift past behind it at different speeds. */}
      <Scrub as="section" mode="pin" className="sx-count" onProgress={countUp}>
        <div className="sx-sticky sx-count-stage">
          {(['english', 'reading', 'math', 'science'] as const).map((id, i) => (
            <div key={id} className={`sx-float sx-float-${i}`} aria-hidden="true">
              <Art
                name={`region-${id}`}
                sizes="(max-width: 767px) 40vw, 22vw"
                className="h-full w-full object-cover"
              />
            </div>
          ))}
          <div className="sx-count-copy sx-wide relative z-10 text-center">
            <p className="label-sm sx-count-label">
              Written for this app — not collected from anywhere
            </p>
            {/* The real count stays readable to assistive tech and before any
                script runs; the animated one is decoration. */}
            <div className="bank-count landing-bank-count sx-count-num mt-3 text-gold-bright">
              <span className="sr-only">{LIBRARY_STATS.totalQuestions.toLocaleString()}</span>
              <span ref={countRef} aria-hidden="true">
                {LIBRARY_STATS.totalQuestions.toLocaleString()}
              </span>
            </div>
            <p className="heading sx-count-line mt-5 text-balance text-[clamp(1.2rem,3vw,1.75rem)] text-parchment-light">
              questions. <span className="text-gold-bright">Every answer explained.</span>
            </p>

            <dl className="mx-auto mt-10 grid max-w-2xl grid-cols-3 gap-3 sm:gap-4">
              {[
                [LIBRARY_STATS.notePages.toLocaleString(), 'Library pages'],
                [LIBRARY_STATS.passages.toLocaleString(), 'passages'],
                ['4', 'regions'],
              ].map(([value, label], i) => (
                <div
                  key={label}
                  className="veil sx-count-tile px-3 py-5 text-center"
                  style={{ '--i': i } as CSSProperties}
                >
                  <dt className="num text-[clamp(1.3rem,3.4vw,1.7rem)] font-semibold leading-none text-parchment-light">
                    {value}
                  </dt>
                  <dd className="label-sm mt-2">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Scrub>

      {/* -------------------------------------------- the map, told as you scroll

          The painted world map, pinned. The camera glides down it while each
          region pops up off the map in colour. See `MapScroll`. */}
      <MapScroll onBegin={begin} />

      {/* ------------------------------------------------------ orientation

          Three cards that fly in from the left, the bottom and the right. */}
      <section className="sx-clip sx-full sx-orient border-b border-leather-700 py-20">
        <div className="sx-wide grid gap-5 md:grid-cols-3">
          {[
            {
              t: 'New to this?',
              d: (
                <>
                  The ACT is a US university admissions test scored on a{' '}
                  <Hl tone="cream">1 to 36</Hl> scale. Practise English, math, reading, and science
                  here, with explanations as you go.
                </>
              ),
            },
            {
              t: 'Who it is for',
              d: (
                <>
                  Students <Hl tone="cream">13 and over</Hl> sitting the ACT. Most are 15 to 17 and
                  somewhere between three months and a week out from test day.
                </>
              ),
            },
            {
              t: 'What it costs you',
              d: (
                <>
                  <Hl tone="cream">Start with one question.</Hl> No payment, no account needed, no
                  app to install. Build a routine at your own pace.
                </>
              ),
            },
          ].map((c, i) => (
            <Scrub key={c.t} className={`veil sx-card sx-from-${i} p-6`}>
              <h3 className="heading text-[16px] text-parchment-light">{c.t}</h3>
              <p className="mt-2 font-read text-[15px] leading-[1.65] text-parchment-dim">{c.d}</p>
            </Scrub>
          ))}
        </div>
        <Scrub className="sx-rise">
          <p className="sx-wide mt-10 text-center font-read text-[15px] text-parchment-dim">
            Longer answers — including whether this actually works, and why it is free —{' '}
            <a
              href={hrefFor({ name: 'faq' })}
              onClick={() => sfx.select()}
              className="text-gold underline underline-offset-4 hover:text-gold-bright"
            >
              are on the FAQ
            </a>
            .
          </p>
        </Scrub>
      </section>

      {/* ---------------------------------------------------- try one now */}
      <section
        id="try-question"
        tabIndex={-1}
        aria-label="Try a practice question"
        className="sx-wide sx-full scroll-mt-8 py-24"
      >
        <SectionIntro
          title={
            <>
              Try <span className="text-gold-bright">one question</span>
            </>
          }
          lead={
            <>
              One of <Hl>{LIBRARY_STATS.totalQuestions.toLocaleString()}</Hl>, drawn at random — and
              the reason <Hl tone="cream">every</Hl> wrong answer is wrong. Nothing is saved and
              nothing is asked of you.
            </>
          }
        />
        {/* A fixed-height placeholder, not a spinner, so the page never jumps
            when the chunk lands. */}
        <Scrub className="sx-rise sx-grow">
          <NearViewport minHeight="420px">
            <Suspense fallback={<div className="proof-sheet mx-auto min-h-[420px] max-w-3xl" />}>
              <TryQuestion onFinish={begin} />
            </Suspense>
          </NearViewport>
        </Scrub>
      </section>

      <Scrub className="sx-wide sx-full sx-rise sx-grow py-24">
        <RankShowcase />
      </Scrub>

      {/* -------------------------------------------------------- features

          On a desktop the section pins and the six cards slide across the
          screen sideways as you scroll down. On a phone they stack, and each
          one tips up off the page and settles as it comes into view. */}
      <Scrub
        as="section"
        mode="pin"
        className="sx-feats sx-clip border-y border-leather-700"
        onProgress={slideFeatures}
      >
        <div className="sx-feats-stage">
          <div className="sx-wide">
            <SectionIntro
              title={
                <>
                  Everything you need to hit <span className="text-gold-bright">your target</span>
                </>
              }
              lead={
                <>
                  Six things that actually <Hl tone="cream">move a score</Hl> — and nothing that
                  just looks busy.
                </>
              }
            />
          </div>

          <div className="sx-feats-track sx-tilt-stage">
            {FEATURES.map((f, i) => (
              <Scrub
                key={f.id}
                className="veil sx-feature"
                style={{ '--i': i % 3, '--n': i } as CSSProperties}
              >
                <span className="sx-feature-num num" aria-hidden="true">
                  0{i + 1}
                </span>
                <span className="sx-feature-glyph flex flex-none items-center justify-center text-gold">
                  <NavGlyph name={f.glyph} size={26} />
                </span>
                <div className="min-w-0">
                  <h3 className="heading sx-feature-title leading-snug text-parchment-light">
                    {f.title}
                  </h3>
                  <p className="sx-feature-detail mt-2 font-read text-parchment-dim">{f.detail}</p>
                </div>
              </Scrub>
            ))}
          </div>
        </div>
      </Scrub>

      {/* ----------------------------------------------------------- steps

          Pinned. A gilt line draws through the three steps, and each one pops
          in as the line reaches it. */}
      <Scrub as="section" mode="pin" className="sx-steps" aria-label="How it works">
        <div className="sx-sticky">
          <div className="sx-wide">
            <div className="sx-steps-head text-center">
              <h2 className="heading text-balance text-[clamp(1.5rem,3.2vw,2rem)] text-parchment-light">
                How it <span className="text-gold-bright">works</span>
              </h2>
              <Ornament />
              <p className="mx-auto max-w-xl font-read text-[15.5px] leading-relaxed text-parchment-dim">
                Three moves, repeated at <Hl tone="cream">every landmark</Hl>, all the way to the
                Summit.
              </p>
            </div>
            <div className="sx-steps-row">
              <span className="sx-steps-line" aria-hidden="true" />
              {STEPS.map((step, i) => (
                <div key={step.n} className="veil sx-step" style={{ '--i': i } as CSSProperties}>
                  <div
                    className="num sx-step-n flex h-12 w-12 flex-none items-center justify-center rounded-full
                               border-2 border-gold-deep bg-leather-900 text-[19px] text-gold"
                  >
                    {step.n}
                  </div>
                  <div className="min-w-0">
                    <h3 className="heading text-[17px] text-parchment-light">{step.title}</h3>
                    <p className="mt-1 font-read text-[15px] leading-[1.6] text-parchment-dim">
                      {step.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Scrub>

      {/* ----------------------------------------------------- act V — the ask

          The camp at dusk, pulling back as you arrive, with one gilt card
          rising over it. The trademark line stays a line of the page rather
          than small print under the footer nav. */}
      <Scrub as="section" mode="view" className="sx-ask">
        <Landscape variant="night" />
        <div className="sx-ask-shade" aria-hidden="true" />
        <div className="sx-wide sx-full relative z-10 py-28 text-center">
          <Scrub className="act-ask sx-rise sx-grow mx-auto max-w-2xl px-8 py-14">
            <h2 className="heading text-[clamp(1.5rem,3.2vw,2rem)] text-parchment-light">
              Ready to <span className="text-gold-bright">set out?</span>
            </h2>
            <Ornament />
            <p className="mx-auto max-w-md font-read text-[15.5px] leading-relaxed text-parchment-dim">
              <Hl tone="woods">Free</Hl>, no downloads, and your progress saves as you go.
            </p>
            <p className="mx-auto mt-3 max-w-md font-read text-[14px] leading-relaxed text-ink-faint">
              Free because it is small and cheap to run — no ads, nothing sold, and no paid tier
              behind this one.{' '}
              <a
                href={hrefFor({ name: 'faq' })}
                onClick={() => sfx.select()}
                className="text-parchment-dim underline underline-offset-4 hover:text-parchment"
              >
                The longer answer
              </a>
              .
            </p>
            <Button
              variant="primary"
              size="lg"
              trailing
              className="mt-8"
              onClick={begin}
              onPointerEnter={warm}
              onFocus={warm}
            >
              Begin your quest
            </Button>
            <p className="mt-5 font-read text-[14px] text-ink-faint">
              Or{' '}
              <a
                href={hrefFor({ name: 'auth', mode: 'signup' })}
                onClick={() => sfx.select()}
                className="text-gold underline underline-offset-4 hover:text-gold-bright"
              >
                create an account
              </a>{' '}
              to carry your progress between devices.
            </p>

            <p className="mx-auto mt-10 max-w-md border-t border-leather-700/60 pt-6 font-read text-[13px] leading-relaxed text-parchment-dim">
              Not affiliated with, endorsed by, or connected to ACT, Inc. “ACT” is their registered
              trademark. <Hl tone="cream">Every question here was written for this app.</Hl>
            </p>
          </Scrub>
        </div>
      </Scrub>

      <footer className="border-t border-leather-700 py-10 text-center">
        <p className="font-script text-[12px] uppercase tracking-[0.2em] text-ink-faint">
          ACT Command · Built for the Enhanced ACT
        </p>
        <nav className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <a
            href={hrefFor({ name: 'faq' })}
            onClick={() => sfx.select()}
            className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline-offset-4 transition-colors hover:text-parchment hover:underline [@media(pointer:coarse)]:min-h-11"
          >
            FAQ
          </a>
          <a
            href={hrefFor({ name: 'privacy' })}
            onClick={() => sfx.select()}
            className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline-offset-4 transition-colors hover:text-parchment hover:underline [@media(pointer:coarse)]:min-h-11"
          >
            Privacy
          </a>
          <a
            href={hrefFor({ name: 'terms' })}
            onClick={() => sfx.select()}
            className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline-offset-4 transition-colors hover:text-parchment hover:underline [@media(pointer:coarse)]:min-h-11"
          >
            Terms
          </a>
          <a
            href={hrefFor({ name: 'cookies' })}
            onClick={() => sfx.select()}
            className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline-offset-4 transition-colors hover:text-parchment hover:underline [@media(pointer:coarse)]:min-h-11"
          >
            Cookies
          </a>
          <a
            href={`mailto:${CONTACT.support}`}
            className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline-offset-4 transition-colors hover:text-parchment hover:underline [@media(pointer:coarse)]:min-h-11"
          >
            Contact
          </a>
        </nav>
        <p className="mx-auto mt-4 max-w-md px-6 font-read text-[12.5px] leading-relaxed text-ink-faint">
          Copyright {new Date().getFullYear()} {OPERATOR_LINE ?? 'ACT Command'} ·{' '}
          <a href={`mailto:${CONTACT.support}`} className="underline underline-offset-2">
            {CONTACT.support}
          </a>
        </p>
        {/* The disclaimer itself now closes act V, where it is legible and
            load-bearing rather than set at twelve point under the nav. It is
            repeated here because this is where a reader looks for it, and a
            page can say true things about itself twice. */}
        <p className="mx-auto mt-4 max-w-md px-6 font-read text-[12.5px] leading-relaxed text-ink-faint">
          Not affiliated with, endorsed by, or connected to ACT, Inc. “ACT” is their registered
          trademark.
        </p>
      </footer>
    </div>
  );
}
