/* Progress: one screen for everything you have done.
 *
 * This was two screens. `stats` held the analytics — projected composite,
 * accuracy by section, twelve weeks of activity, the topic table — and
 * `profile` held the identity: traveller, rank, the rank ladder, achievements,
 * a library tally. Neither was reachable from the other except through the
 * rail, `profile` had no nav slot at all, and the split ran straight through
 * the middle of one question. "How am I doing" is answered by the estimate
 * *and* by the rank, and a student had to know a second screen existed to see
 * half of it.
 *
 * So: one destination. The order is what a person actually asks, in order —
 * who am I, how far up am I, what will I score, where am I weak, what have I
 * collected. `profile` still resolves, to here, because links to it exist in
 * the wild.
 *
 * The traveller picker went the other way, to Settings. Choosing an avatar is
 * a preference you set once, not progress you come back to read, and it was
 * sitting between the rank ladder and the achievement wall. */

import type { Progress } from '@/types';
import { type CSSProperties, useMemo } from 'react';
import { PATH_BY_ID } from '@/content/zones';
import { SECTIONS, SECTION_BY_ID } from '@/content/sections';
import { hrefFor, useNavigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import {
  ACHIEVEMENTS,
  dailyActivity,
  estimatedComposite,
  sectionAccuracy,
  topicStats,
} from '@/lib/progress';
import { titleCase } from '@/lib/utils';
import { Page } from '@/components/Shell';
import { Button, SectionHeading, EmptyState } from '@/components/ui';
import { AchievementBadge } from '@/components/RankSigil';
import { RankLadder } from '@/components/RankLadder';
import { ScoreCaveat } from '@/components/ScoreCaveat';
import { ActivityChart, MIN_TREND_POINTS, ScoreTrend, fullTests } from '@/components/StatCharts';
import { HeroSprite } from '@/game/HeroSprite';

/* ---------------------------------------------------------------- stats */

export function StatsScreen() {
  const navigate = useNavigate();
  const { progress, playerName } = useStore();

  const unlocked = new Set(progress.achievements);
  const { answered } = progress.tally;

  return (
    <Page className="pg">
      <SectionHeading
        eyebrow="Everything you have done"
        title="Progress"
        scene="summit"
        detail="Every number here comes from questions you have actually answered."
      />

      <div className="pg-top">
        <div className="hm-card pg-id">
          <HeroSprite hero={progress.hero} height={84} />
          <div className="min-w-0">
            <span className="hm-label">Traveler</span>
            <h2 className="pg-name">{playerName}</h2>
            <span className="hm-small">
              {progress.xp.toLocaleString()} XP from {answered.toLocaleString()} question
              {answered === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <div className="hm-card pg-ladder">
          <RankLadder xp={progress.xp} title={<h2 className="pg-card-title">Your rank</h2>} />
        </div>
      </div>

      {answered === 0 ? (
        <EmptyState
          art="scroll"
          title="Your progress starts with one question"
          action={
            <Button variant="primary" onClick={() => navigate({ name: 'drills' })}>
              Start practicing
            </Button>
          }
          detail="Answer some questions and this fills in with an estimated score, accuracy by section and topic, and your activity."
        />
      ) : (
        <StatsBody progress={progress} />
      )}

      <div className="hm-section-head pg-gap">
        <h2>Achievements</h2>
        <span className="hm-small">
          {unlocked.size} of {ACHIEVEMENTS.length} earned
        </span>
      </div>
      <div className="pg-medals">
        {ACHIEVEMENTS.map((a) => {
          const got = unlocked.has(a.id);
          return (
            <div key={a.id} className="pg-medal" data-got={got || undefined}>
              <AchievementBadge icon={a.icon} tier={a.tier} earned={got} size={40} />
              <div className="min-w-0">
                <span className="pg-medal-name">
                  {a.name}
                  <span className="sr-only">{got ? ', earned' : ', not yet earned'}</span>
                </span>
                <span className="hm-small">{a.detail}</span>
              </div>
            </div>
          );
        })}
      </div>

      <a href={hrefFor({ name: 'codex' })} className="hm-banner pg-gap">
        <span className="min-w-0 flex-[1_1_16rem]">
          <span className="hm-banner-title">The Codex</span>
          <span className="hm-small">
            Fourteen pieces of lore that open as you clear ground on each road.
          </span>
        </span>
        <span className="hm-link">Open the Codex</span>
      </a>
    </Page>
  );
}

function StatsBody({ progress }: { progress: Progress }) {
  const estimate = estimatedComposite(progress);
  const allTopics = useMemo(() => topicStats(progress).filter((t) => t.attempts >= 2), [progress]);

  const sectionsNeedingWork = useMemo(
    () => SECTIONS.filter((s) => s.id !== 'science' && sectionAccuracy(progress, s.id).n < 8),
    [progress],
  );

  const activity = useMemo(() => dailyActivity(progress, 84), [progress]);

  const tests = progress.testHistory;
  const { answered, correct: totalCorrect } = progress.tally;
  const overallAccuracy = answered ? totalCorrect / answered : 0;
  const gap = estimate !== null ? progress.targetScore - estimate : null;

  return (
    <>
      <div className="hm-card pg-score">
        <div>
          <span className="hm-label">Estimated composite</span>
          <div className="pg-score-line">
            <span className="pg-score-n">{estimate !== null ? estimate : '--'}</span>
            <span className="hm-small">of 36, goal {progress.targetScore}</span>
          </div>
          <p className="pg-score-note">
            {gap === null ? (
              <>
                An estimate needs two sections with at least eight answers each.
                {sectionsNeedingWork.length > 0 &&
                  ` Still short in ${sectionsNeedingWork.map((s) => s.name).join(', ')}.`}
              </>
            ) : gap <= 0 ? (
              'You are at your goal. Raise it, or hold it steady under a clock.'
            ) : (
              `${gap} point${gap === 1 ? '' : 's'} to your goal.`
            )}
          </p>
          {estimate !== null && <ScoreCaveat kind="estimate" className="mt-3 max-w-md" />}
        </div>
        <div className="pg-trend">
          {fullTests(tests).length >= MIN_TREND_POINTS ? (
            <ScoreTrend tests={tests} target={progress.targetScore} />
          ) : (
            <p className="hm-small">
              Your score line appears after two four-section timed tests. You have{' '}
              {fullTests(tests).length === 0 ? 'none' : 'one'} so far.{' '}
              <a href={hrefFor({ name: 'tests' })} className="hm-link">
                Go to Timed tests
              </a>
            </p>
          )}
        </div>
      </div>

      <dl className="hm-facts pg-facts">
        <Figure label="Accuracy" value={`${Math.round(overallAccuracy * 100)}%`} />
        <Figure label="Answered" value={answered.toLocaleString()} />
        <Figure label="Day streak" value={String(progress.dayStreak)} />
        <Figure label="Timed tests" value={String(tests.length)} />
      </dl>

      <div className="hm-section-head pg-gap">
        <h2>By section</h2>
      </div>
      <div className="pg-sections">
        {SECTIONS.map((section) => {
          const { n, ok, pct } = sectionAccuracy(progress, section.id);
          const path = PATH_BY_ID[section.id];
          const zones = path.nodes.filter((z) => progress.zonesCleared[z.id] !== undefined).length;
          return (
            <div
              key={section.id}
              className="hm-card pg-section"
              style={{ '--pg-accent': section.fill } as CSSProperties}
            >
              <div className="pg-section-top">
                <span className="pg-section-name">
                  <i aria-hidden="true" />
                  {section.name}
                </span>
                <span className="pg-section-pct">
                  {n >= 5 ? `${Math.round(pct * 100)}%` : '--'}
                </span>
              </div>
              <div className="pg-bar">
                <span style={{ width: `${Math.round(pct * 100)}%` }} />
              </div>
              <div className="pg-section-foot">
                <span>
                  {ok} of {n} right
                </span>
                <span>
                  {zones} of {path.nodes.length} landmarks
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hm-section-head pg-gap">
        <h2>Last 12 weeks</h2>
      </div>
      <div className="hm-card">
        <ActivityChart counts={activity} />
      </div>

      {allTopics.length > 0 && (
        <>
          <div className="hm-section-head pg-gap">
            <h2>Every topic you have tried</h2>
            <span className="hm-small">{allTopics.length} topics</span>
          </div>
          <div className="pg-topics">
            {allTopics.map((t) => {
              const meta = t.section === 'zone' ? undefined : SECTION_BY_ID[t.section];
              const tone = t.accuracy < 0.5 ? 'low' : t.accuracy < 0.75 ? 'mid' : 'high';
              return (
                <div
                  key={`${t.section}-${t.topic}`}
                  className="pg-topic"
                  style={{ '--pg-accent': meta?.fill } as CSSProperties}
                >
                  <span className="pg-topic-name">
                    <i aria-hidden="true" />
                    {titleCase(t.topic)}
                  </span>
                  <span className="pg-bar" data-tone={tone}>
                    <span style={{ width: `${Math.round(t.accuracy * 100)}%` }} />
                  </span>
                  <span className="pg-topic-n">
                    {t.correct}/{t.attempts}
                  </span>
                  <span className="pg-topic-s">{t.avgSeconds.toFixed(0)}s each</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="hm-fact">
      <dd className="hm-fact-value">{value}</dd>
      <dt className="hm-small">{label}</dt>
    </div>
  );
}
