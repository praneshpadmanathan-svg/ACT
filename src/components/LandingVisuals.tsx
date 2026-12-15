/* The pictures on the lower half of the landing page: the test at a glance,
   a small scene for each tool, and one for each of the three steps. Each one
   is drawn from real parts of the app (the real section lengths, the real
   pass mark, the real review gaps) and anything that is only an example says
   so. */

import type { CSSProperties } from 'react';
import { SECTIONS } from '@/content/sections';
import { RANKS } from '@/lib/progress';
import { cx } from '@/lib/utils';
import { Art } from './Art';
import { Glyph } from './Icon';
import { RankSigil } from './RankSigil';

/* ------------------------------------------------------------ at a glance */

export function ActGlance() {
  const required = SECTIONS.filter((s) => s.id !== 'science');
  const requiredMinutes = required.reduce((n, s) => n + s.minutes, 0);
  return (
    <div className="lv-glance">
      <div className="lv-panel lv-glance-time">
        <div className="lv-panel-head">
          <p className="lv-mono text-gold-light">Test day</p>
          <p className="lv-mono text-parchment-dim">
            {requiredMinutes} min required, plus 40 if you take Science
          </p>
        </div>
        <div className="lv-timeline" role="img" aria-label="The four ACT sections, sized by time">
          {SECTIONS.map((s, i) => (
            <div
              key={s.id}
              className={cx('lv-seg', s.id === 'science' && 'lv-seg-optional')}
              style={{ flexGrow: s.minutes, '--seg': s.color, '--i': i } as CSSProperties}
            >
              <span className="lv-seg-bar" />
              <p className="lv-seg-name">
                {s.name}
                {s.id === 'science' && <span className="lv-tag">Optional</span>}
              </p>
              <p className="lv-mono text-parchment-dim">
                {s.questionCount} q <span aria-hidden="true">/</span> {s.minutes} min
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="lv-panel lv-glance-score">
        <div className="lv-panel-head">
          <p className="lv-mono text-gold-light">How it is scored</p>
          <span className="lv-tag">Example</span>
        </div>
        <div className="lv-composite" aria-hidden="true">
          {[
            ['English', 28],
            ['Math', 31],
            ['Reading', 30],
          ].map(([name, n]) => (
            <div key={name} className="lv-score-chip">
              <span className="lv-mono text-parchment-dim">{name}</span>
              <span className="lv-score-num">{n}</span>
            </div>
          ))}
          <span className="lv-op">=</span>
          <div className="lv-score-chip lv-score-total">
            <span className="lv-mono">Composite</span>
            <span className="lv-score-num">30</span>
          </div>
        </div>
        <div className="lv-scale" aria-hidden="true">
          <span className="lv-scale-bar" />
          <span className="lv-scale-mark" style={{ '--at': (30 - 1) / 35 } as CSSProperties} />
          <div className="lv-scale-ticks lv-mono">
            {[1, 12, 18, 24, 30, 36].map((t) => (
              <span key={t} style={{ '--at': (t - 1) / 35 } as CSSProperties}>
                {t}
              </span>
            ))}
          </div>
        </div>
        <p className="lv-note">
          Each section is scored 1 to 36. The composite is the average of English, Math and Reading.
        </p>
      </div>

      <div className="lv-facts">
        {(
          [
            ['spark', 'Completely free', 'No limits, no card'],
            ['flag', 'No account needed', 'Start as a guest'],
            ['compass', 'Ages 13 and up', 'Built for test takers'],
          ] as const
        ).map(([g, t, d]) => (
          <div key={t} className="lv-fact">
            <span className="lv-fact-icon">
              <Glyph name={g} size={18} />
            </span>
            <div>
              <p className="lv-fact-title">{t}</p>
              <p className="text-parchment-dim">{d}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------- feature scenes */

function RegionsScene() {
  const nodes: { id: string; state: 'done' | 'now' | 'locked' }[] = [
    { id: 'english', state: 'done' },
    { id: 'reading', state: 'done' },
    { id: 'math', state: 'now' },
    { id: 'science', state: 'locked' },
  ];
  return (
    <div className="lv-scene lv-road">
      <span className="lv-road-line" />
      {nodes.map((n, i) => {
        const s = SECTIONS.find((x) => x.id === n.id)!;
        return (
          <span
            key={n.id}
            className={cx('lv-node', `lv-node-${n.state}`)}
            style={{ '--seg': s.color, '--i': i } as CSSProperties}
          >
            {n.state === 'done' ? <Glyph name="check" size={14} strokeWidth={2.4} /> : s.name[0]}
            <span className="lv-mono lv-node-label">{s.name}</span>
          </span>
        );
      })}
    </div>
  );
}

function QuestionScene() {
  return (
    <div className="lv-scene lv-question">
      <p className="lv-q">
        The list of supplies <u>&nbsp;&nbsp;&nbsp;&nbsp;</u> on the table.
      </p>
      <div className="lv-choice lv-choice-right">
        <span className="lv-key">A</span> is
        <Glyph name="check" size={15} strokeWidth={2.4} className="ml-auto" />
      </div>
      <div className="lv-choice lv-choice-wrong">
        <span className="lv-key">B</span> are
        <span className="lv-why">The subject is list, not supplies</span>
      </div>
    </div>
  );
}

function LessonScene() {
  return (
    <div className="lv-scene lv-lesson">
      {(
        [
          ['Rule', 'One idea, stated plainly'],
          ['Example', 'Worked through, step by step'],
          ['Trap', 'The mistake that costs points'],
        ] as const
      ).map(([k, v], i) => (
        <div
          key={k}
          className={cx('lv-lesson-row', k === 'Trap' && 'lv-lesson-trap')}
          style={{ '--i': i } as CSSProperties}
        >
          <span className="lv-mono">{k}</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

function GuideScene() {
  return (
    <div className="lv-scene lv-guide">
      <span className="lv-guide-face">
        <Art name="wizzy" sizes="64px" className="h-full w-full object-contain" />
      </span>
      <div className="lv-guide-bubble">
        <p className="lv-mono text-gold-light">Next landmark</p>
        <p>Semicolons. Six questions, one rule. Here is the rule first.</p>
      </div>
    </div>
  );
}

function ReviewScene() {
  const gaps = [
    ['1 day', 16],
    ['3 days', 42],
    ['1 week', 70],
    ['16 days', 100],
  ] as const;
  return (
    <div className="lv-scene lv-review">
      <p className="lv-mono text-parchment-dim">A miss, coming back at longer gaps</p>
      <div className="lv-review-row">
        <span className="lv-review-miss">
          <Glyph name="cross" size={12} strokeWidth={2.6} />
        </span>
        {gaps.map(([label, x]) => (
          <span key={label} className="lv-review-dot" style={{ '--x': x } as CSSProperties}>
            <span className="lv-mono">{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function TimedScene() {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="lv-scene lv-timed">
      <svg viewBox="0 0 84 84" className="lv-ring" aria-hidden="true">
        <circle cx="42" cy="42" r={r} className="lv-ring-track" />
        <circle
          cx="42"
          cy="42"
          r={r}
          className="lv-ring-arc"
          strokeDasharray={c}
          strokeDashoffset={c * 0.38}
          transform="rotate(-90 42 42)"
        />
        <text x="42" y="47" textAnchor="middle" className="lv-ring-text">
          21:40
        </text>
      </svg>
      <div>
        <p className="lv-mono text-parchment-dim">
          Estimated score <span className="lv-tag">Example</span>
        </p>
        <p className="lv-timed-score">27</p>
        <p className="lv-mono text-parchment-dim">Costing you most: commas</p>
      </div>
    </div>
  );
}

export function FeatureScene({ id }: { id: string }) {
  switch (id) {
    case 'regions':
      return <RegionsScene />;
    case 'questions':
      return <QuestionScene />;
    case 'lessons':
      return <LessonScene />;
    case 'guide':
      return <GuideScene />;
    case 'review':
      return <ReviewScene />;
    case 'summit':
      return <TimedScene />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------ step scenes */

export function StepScene({ n }: { n: string }) {
  if (n === '1') {
    return (
      <div className="lv-step-scene lv-step-page" aria-hidden="true">
        <span className="lv-mono">Lesson</span>
        <span className="lv-ln" />
        <span className="lv-ln lv-ln-80" />
        <span className="lv-ln lv-ln-60" />
        <span className="lv-ln lv-ln-trap" />
      </div>
    );
  }
  if (n === '2') {
    return (
      <div className="lv-step-scene lv-step-pips" aria-hidden="true">
        {[1, 1, 1, 0, 1, 1].map((ok, i) => (
          <span key={i} className={ok ? 'lv-pip-ok' : 'lv-pip-miss'}>
            <Glyph name={ok ? 'check' : 'cross'} size={13} strokeWidth={2.6} />
          </span>
        ))}
        <span className="lv-mono lv-pips-label">5 of 6 opens the next landmark</span>
      </div>
    );
  }
  const shown = [RANKS[0], RANKS[2], RANKS[4]].filter((r): r is NonNullable<typeof r> =>
    Boolean(r),
  );
  return (
    <div className="lv-step-scene lv-step-climb" aria-hidden="true">
      {shown.map((r, i) => (
        <span key={r.id} className="lv-climb" style={{ '--h': `${40 + i * 30}%` } as CSSProperties}>
          <RankSigil rank={r} size={40} aura={false} decorative />
          <span className="lv-mono">{r.name}</span>
        </span>
      ))}
    </div>
  );
}
