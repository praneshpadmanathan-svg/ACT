/* The tour a new player gets before anything is asked of them: what the test
   is, how the map turns it into a road, how a landmark opens, what XP and the
   ranks are for, the guardians, the tools for the days between, and who points
   the way. Seven short chapters, each one picture and two sentences, so it can
   be read in about two minutes or skipped in one press.

   It is also the "How it works" screen, reachable from the nav at any time. */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { SECTIONS } from '@/content/sections';
import { REGIONS, REGION_ORDER } from '@/content/regionFlavor';
import { PATH_BY_ID } from '@/content/zones';
import { LIBRARY_STATS } from '@/content/stats';
import { RANKS } from '@/lib/progress';
import { sfx } from '@/lib/sfx';
import { cx } from '@/lib/utils';
import { Art } from './Art';
import { Glyph } from './Icon';
import { NavGlyph } from './NavGlyph';
import { RankSigil } from './RankSigil';
import { PixelSky } from './PixelSky';
import { BossArt } from '@/game/BossArt';
import { BOSSES } from '@/game/bosses';
import './journey.css';

const LANDMARKS = REGION_ORDER.reduce((n, id) => n + (PATH_BY_ID[id]?.nodes.length ?? 0), 0);

interface Chapter {
  id: string;
  kicker: string;
  title: ReactNode;
  body: ReactNode;
  visual: ReactNode;
}

/* ------------------------------------------------------------------ visuals */

function WelcomeVisual() {
  return (
    <div className="jv-welcome">
      <div className="jv-welcome-regions">
        {REGION_ORDER.map((id, i) => (
          <div key={id} className="jv-welcome-tile" style={{ '--i': i } as CSSProperties}>
            <Art
              name={`region-${id}`}
              sizes="(max-width: 767px) 40vw, 18vw"
              className="h-full w-full object-cover"
            />
          </div>
        ))}
      </div>
      <div className="jv-welcome-wizzy">
        <Art name="wizzy" sizes="200px" className="h-full w-full object-contain" />
      </div>
    </div>
  );
}

function SectionsVisual() {
  const total = SECTIONS.reduce((n, s) => n + s.minutes, 0);
  return (
    <div className="jv-sections">
      <div
        className="jv-bar"
        role="img"
        aria-label="The four sections of the ACT, sized by their time limits"
      >
        {SECTIONS.map((s) => (
          <span
            key={s.id}
            className={cx('jv-bar-seg', s.id === 'science' && 'jv-bar-seg-optional')}
            style={{ flexGrow: s.minutes, '--seg': s.color } as CSSProperties}
          />
        ))}
      </div>
      <p className="jv-mono jv-bar-scale">
        <span>0 min</span>
        <span>{total} min with Science</span>
      </p>
      <div className="jv-region-grid">
        {SECTIONS.map((s) => (
          <div key={s.id} className="jv-region-card">
            <div className="jv-region-art">
              <Art
                name={`region-${s.id}`}
                sizes="(max-width: 767px) 44vw, 14vw"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="jv-region-meta">
              <p className="jv-region-name">
                <span className="jv-dot" style={{ background: s.color }} />
                {s.name}
                {s.id === 'science' && <span className="jv-tag">Optional</span>}
              </p>
              <p className="jv-mono text-parchment-dim">{REGIONS[s.id].title}</p>
              <p className="jv-mono jv-region-figures">
                <b>{s.questionCount}</b> questions <span aria-hidden="true">/</span>{' '}
                <b>{s.minutes}</b> min
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LandmarkVisual() {
  return (
    <div className="jv-loop" aria-hidden="true">
      <div className="jv-loop-card">
        <p className="jv-mono jv-loop-step">01 Lesson</p>
        <div className="jv-page">
          <p className="jv-page-title">Commas with a FANBOYS word</p>
          <span className="jv-line" />
          <span className="jv-line jv-line-short" />
          <div className="jv-page-rule">
            <span className="jv-mono">Rule</span>
            Two full sentences joined by and, but, or: comma before the joining word.
          </div>
          <div className="jv-page-trap">
            <span className="jv-mono">Trap</span>A comma with no joining word is a run-on.
          </div>
        </div>
      </div>
      <Glyph name="chevronRight" size={22} className="jv-loop-arrow" />
      <div className="jv-loop-card">
        <p className="jv-mono jv-loop-step">02 Quiz</p>
        <div className="jv-quiz">
          <div className="jv-pips">
            {[1, 1, 1, 0, 1, 1].map((ok, i) => (
              <span
                key={i}
                className={cx('jv-pip', ok ? 'jv-pip-ok' : 'jv-pip-miss')}
                style={{ '--i': i } as CSSProperties}
              >
                <Glyph name={ok ? 'check' : 'cross'} size={14} strokeWidth={2.4} />
              </span>
            ))}
          </div>
          <p className="jv-quiz-score">
            <span className="jv-big">5</span>
            <span className="jv-mono"> of 6</span>
          </p>
          <p className="jv-mono text-parchment-dim">Passed. Five is the mark.</p>
        </div>
      </div>
      <Glyph name="chevronRight" size={22} className="jv-loop-arrow" />
      <div className="jv-loop-card jv-loop-open">
        <p className="jv-mono jv-loop-step">03 Next landmark</p>
        <div className="jv-unlock">
          <span className="jv-unlock-ring">
            <Glyph name="flag" size={26} />
          </span>
          <p className="jv-unlock-label">Open</p>
        </div>
      </div>
    </div>
  );
}

function RanksVisual() {
  const max = RANKS[RANKS.length - 1]!.xp;
  return (
    <div className="jv-ranks">
      {RANKS.map((r, i) => (
        <div key={r.id} className="jv-rank" style={{ '--i': i } as CSSProperties}>
          <div
            className="jv-rank-bar"
            style={{ '--h': `${18 + (r.xp / max) * 82}%` } as CSSProperties}
          >
            <RankSigil rank={r} size={44} aura={false} decorative />
          </div>
          <p className="jv-rank-name">{r.name}</p>
          <p className="jv-mono text-parchment-dim">{r.xp.toLocaleString()} XP</p>
        </div>
      ))}
    </div>
  );
}

function GuardiansVisual() {
  return (
    <div className="jv-guardians">
      {REGION_ORDER.map((id, i) => (
        <div key={id} className="jv-guardian" style={{ '--i': i } as CSSProperties}>
          <div className="jv-guardian-art">
            <BossArt section={id} state="idle" className="h-full" />
          </div>
          <p className="jv-guardian-name">{BOSSES[id].name}</p>
          <p className="jv-mono text-parchment-dim">{REGIONS[id].title}</p>
        </div>
      ))}
    </div>
  );
}

function ToolsVisual() {
  const tools: {
    glyph: Parameters<typeof NavGlyph>[0]['name'];
    name: string;
    line: string;
    figure: string;
  }[] = [
    {
      glyph: 'sword',
      name: 'Practice',
      line: 'Any topic, any time',
      figure: `${LIBRARY_STATS.drillQuestions.toLocaleString()} questions`,
    },
    {
      glyph: 'hourglass',
      name: 'Review',
      line: 'Your misses come back',
      figure: 'Longer gaps each time',
    },
    {
      glyph: 'book',
      name: 'Library',
      line: 'Every rule, explained',
      figure: `${LIBRARY_STATS.notePages} pages`,
    },
    {
      glyph: 'crown',
      name: 'Timed practice',
      line: 'A clock and a score report',
      figure: 'Scored 1 to 36',
    },
  ];
  return (
    <div className="jv-tools">
      {tools.map((t, i) => (
        <div key={t.name} className="jv-tool" style={{ '--i': i } as CSSProperties}>
          <span className="jv-tool-icon">
            <NavGlyph name={t.glyph} size={22} />
          </span>
          <p className="jv-tool-name">{t.name}</p>
          <p className="text-parchment-dim">{t.line}</p>
          <p className="jv-mono jv-tool-figure">{t.figure}</p>
        </div>
      ))}
      <div className="jv-review-curve" aria-hidden="true">
        <p className="jv-mono text-parchment-dim">
          Each time you get a missed question right, it waits longer
        </p>
        <div className="jv-curve-row">
          {['1 day', '3 days', '1 week', '16 days'].map((d, i) => (
            <span
              key={d}
              className="jv-curve-dot"
              style={{ '--x': [6, 19, 44, 100][i] } as CSSProperties}
            >
              <span className="jv-mono">{d}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function GuideVisual() {
  return (
    <div className="jv-guide">
      <div className="jv-guide-wizzy">
        <Art name="wizzy" sizes="260px" className="h-full w-full object-contain" />
      </div>
      <div className="jv-bubble">
        <p className="jv-mono text-gold-light">Wizzy</p>
        <p>
          Next up is commas. Six questions, and I will show you the one rule they all test before
          you start.
        </p>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- chapters */

const CHAPTERS: Chapter[] = [
  {
    id: 'welcome',
    kicker: 'Welcome',
    title: (
      <>
        Your road to a <em>better score</em>
      </>
    ),
    body: (
      <>
        ACT Command turns the test into a journey you walk one landmark at a time. Here is how it
        works, in about two minutes.
      </>
    ),
    visual: <WelcomeVisual />,
  },
  {
    id: 'sections',
    kicker: 'The test',
    title: (
      <>
        Four sections, <em>four regions</em>
      </>
    ),
    body: (
      <>
        The ACT is scored from 1 to 36. Each section is a region of the map. Science is optional on
        the Enhanced ACT, and your composite comes from English, Math and Reading.
      </>
    ),
    visual: <SectionsVisual />,
  },
  {
    id: 'landmarks',
    kicker: 'The road',
    title: (
      <>
        Learn it, <em>then prove it</em>
      </>
    ),
    body: (
      <>
        Each of the {LANDMARKS} landmarks teaches one skill. Read the short lesson, then get 5 of 6
        on its quiz to open the next one. Nothing opens by accident.
      </>
    ),
    visual: <LandmarkVisual />,
  },
  {
    id: 'ranks',
    kicker: 'Your progress',
    title: (
      <>
        XP, and <em>seven ranks</em>
      </>
    ),
    body: (
      <>
        Lessons, quizzes and practice all earn XP. Enough of it moves you up a rank, from Inkling to
        the top, so you can see the work adding up.
      </>
    ),
    visual: <RanksVisual />,
  },
  {
    id: 'guardians',
    kicker: 'The challenges',
    title: (
      <>
        A guardian <em>at every border</em>
      </>
    ),
    body: (
      <>
        Each region ends with a guardian. Beat it in a duel of real questions to claim the region.
        Lose, and you go back to the road with a better idea of what to study.
      </>
    ),
    visual: <GuardiansVisual />,
  },
  {
    id: 'tools',
    kicker: 'Between landmarks',
    title: (
      <>
        Tools for <em>the days between</em>
      </>
    ),
    body: (
      <>
        Practice any topic, clear the questions you missed before, look up any rule, or take a timed
        set and get an estimated score with the topics costing you points.
      </>
    ),
    visual: <ToolsVisual />,
  },
  {
    id: 'guide',
    kicker: 'Your guide',
    title: (
      <>
        Wizzy <em>points the way</em>
      </>
    ),
    body: (
      <>
        You will never have to wonder what to do next. Home always shows the one thing to do today,
        and Wizzy tells you what each landmark teaches before you commit.
      </>
    ),
    visual: <GuideVisual />,
  },
];

/* ---------------------------------------------------------------- the tour */

export function Journey({
  doneLabel,
  onDone,
  skipLabel = 'Skip the tour',
}: {
  doneLabel: string;
  onDone: () => void;
  skipLabel?: string;
}) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const last = CHAPTERS.length - 1;
  const chapter = CHAPTERS[index] ?? CHAPTERS[0]!;

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(last, to));
      if (next === index) return;
      sfx.select();
      setDir(next > index ? 1 : -1);
      setIndex(next);
    },
    [index, last],
  );

  const forward = useCallback(() => {
    if (index === last) onDone();
    else go(index + 1);
  }, [go, index, last, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') forward();
      else if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forward, go, index]);

  /* Move focus to the new chapter's title, so a screen reader hears it and a
     keyboard user carries on from the top of it. */
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [index]);

  return (
    <main className="journey" aria-label="How ACT Command works">
      <PixelSky className="journey-sky" />
      <div className="journey-shade" aria-hidden="true" />

      <header className="journey-top">
        <span className="journey-brand">
          <Glyph name="spark" size={13} className="text-gold-light" />
          ACT Command
        </span>
        <button type="button" className="journey-skip" onClick={onDone}>
          {skipLabel}
        </button>
      </header>

      <div key={chapter.id} className="journey-chapter" data-dir={dir}>
        <div className="journey-copy">
          <p className="jv-mono journey-kicker">
            {String(index + 1).padStart(2, '0')} / {String(CHAPTERS.length).padStart(2, '0')}
            <span className="journey-kicker-sep" aria-hidden="true" />
            {chapter.kicker}
          </p>
          <h1 ref={headingRef} tabIndex={-1} className="journey-title">
            {chapter.title}
          </h1>
          <p className="journey-body">{chapter.body}</p>
        </div>
        <div className="journey-visual">{chapter.visual}</div>
      </div>

      <footer className="journey-bottom">
        <div className="journey-dots" role="tablist" aria-label="Chapters">
          {CHAPTERS.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`${i + 1}. ${c.kicker}`}
              className={cx('journey-dot', i === index && 'is-on', i < index && 'is-done')}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <div className="journey-nav">
          {index > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => go(index - 1)}>
              Back
            </button>
          )}
          <button type="button" className="btn btn-primary btn-lg" onClick={forward}>
            {index === last ? doneLabel : 'Next'}
            <Glyph name="chevronRight" size={16} strokeWidth={2} />
          </button>
        </div>
      </footer>
    </main>
  );
}
