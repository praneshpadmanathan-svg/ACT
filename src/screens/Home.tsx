/* Camp — the dashboard.

   Set inside the campaign tent from the artwork. Answers three questions
   immediately: where am I, what do I do next, and how far from the target. */

import { PAYMENTS_ON, useMembership } from '@/lib/membership';
import { useState, type CSSProperties } from 'react';

import { PATH_BY_ID } from '@/content/zones';
import { SECTION_BY_ID } from '@/content/sections';
import { hrefFor, useNavigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import { usePrefs } from '@/lib/prefs';
import { dueQuestionIds } from '@/lib/normalize';
import {
  DAILY_SIZE,
  dailyDone,
  dayKey,
  rankProgress,
  trackStatus,
  weakestTopics,
} from '@/lib/progress';
import { dailyBlurb } from '@/lib/daily';
import { daysUntilTest, drillable, todaysPlan, weekProgress } from '@/lib/plan';
import { readRaw, writeRaw } from '@/lib/storage';
import { cloudEnabled } from '@/lib/supabase';
import { sfx } from '@/lib/sfx';
import { titleCase } from '@/lib/utils';
import { Page } from '@/components/Shell';
import { Button, RankBadge } from '@/components/ui';
import { Magnetic, useVelocityTilt } from '@/components/Craft';
import { Glyph } from '@/components/Icon';
import { useZoneProgress } from '@/lib/zoneProgress';
import { REGIONS, REGION_ORDER } from '@/content/regionFlavor';
import { nextChapter } from '@/game/story';
import { Art } from '@/components/Art';
import { PixelSky } from '@/components/PixelSky';

/** Dismissal of the "make an account" nudge, so it asks once and takes no for
 *  an answer. Nagging a teenager for an email address is how you lose them. */
const SAVE_PROMPT_KEY = 'act-command:save-prompt-dismissed';

export function Home() {
  const { progress, rank, playerName, isGuest } = useStore();
  const roadsRef = useVelocityTilt<HTMLDivElement>('.hm-road');
  const navigate = useNavigate();
  const { current, cleared, total } = useZoneProgress();
  const { prefs } = usePrefs();

  const { pct, next } = rankProgress(progress.xp);
  const status = trackStatus(progress);
  const days = daysUntilTest(progress);
  const reviewDue = dueQuestionIds(progress).length;
  const weak = weakestTopics(progress, 12).filter(drillable).slice(0, 3);
  const pendingChapter = nextChapter(progress, { cleared, total });

  const [savePromptHidden, setSavePromptHidden] = useState(() => readRaw(SAVE_PROMPT_KEY) === '1');

  const currentZone = current ? { id: current.zone.id, name: current.zone.name } : null;
  const plan = todaysPlan(progress, currentZone, new Date(), prefs.timeAllowance);
  const lead = plan.steps[0];
  const rest = plan.steps.slice(1);
  const week = weekProgress(progress);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="relative isolate min-h-dvh">
      <PixelSky className="hm-sky" />

      <Page className="hm">
        {/* ------------------------------------------------------------ head */}
        <header className="hm-head">
          <div className="min-w-0">
            <p className="hm-kicker">{today}</p>
            <h1 className="hm-title">
              {greeting}, <em>{isGuest ? 'traveler' : playerName}</em>.
            </h1>
          </div>
          <dl className="hm-facts">
            <Fact
              label="Day streak"
              value={String(progress.dayStreak)}
              tone={progress.dayStreak > 0 ? 'warm' : undefined}
            />
            <Fact
              label={status.current !== null ? `Estimate, aim ${progress.targetScore}` : 'Target'}
              value={
                status.current !== null ? String(status.current) : String(progress.targetScore)
              }
              title="Estimated from practice accuracy, not a scored test"
            />
            {days !== null && days >= 0 && (
              <Fact label={days === 1 ? 'Day to test' : 'Days to test'} value={String(days)} />
            )}
          </dl>
        </header>

        {/* ------------------------------------------------------------- top */}
        <div className="hm-top">
          {lead && (
            <button
              type="button"
              onClick={() => {
                sfx.select();
                navigate(lead.to);
              }}
              className="hm-next"
              style={
                current
                  ? ({ '--hm-accent': REGIONS[current.section].color } as CSSProperties)
                  : undefined
              }
            >
              {current && lead.kind === 'zone' && (
                <Art
                  name={`region-${current.section}`}
                  sizes="(min-width: 1024px) 520px, 100vw"
                  className="hm-next-art"
                />
              )}
              <span className="hm-next-body">
                <span className="hm-kicker">
                  {plan.done ? 'Goal met for today. Keep going?' : 'Up next'}
                  <span className="hm-dot" aria-hidden="true" />
                  about {lead.minutes} min
                </span>
                <span className="hm-next-title">{lead.title}</span>
                <span className="hm-next-detail">
                  {current && lead.kind === 'zone'
                    ? `${REGIONS[current.section].title}, landmark ${current.index + 1}. ${lead.detail}`
                    : lead.detail}
                </span>
                <Magnetic className="hm-next-cta-wrap">
                  <span className="btn btn-primary btn-lg hm-next-cta">
                    <span data-magnetic-label className="inline-flex items-center gap-[inherit]">
                      {lead.kind === 'review'
                        ? 'Start reviewing'
                        : lead.kind === 'test'
                          ? 'Start timed practice'
                          : 'Begin'}
                      <Glyph name="chevronRight" size={15} strokeWidth={2} />
                    </span>
                  </span>
                </Magnetic>
              </span>
            </button>
          )}

          <div className="hm-side">
            <a href={hrefFor({ name: 'stats' })} className="hm-card hm-rank">
              <RankBadge rank={rank} size={64} aura={false} decorative />
              <span className="min-w-0 flex-1">
                <span className="hm-label">Your rank</span>
                <span className="hm-rank-name">{rank.name}</span>
                <span className="hm-bar" aria-hidden="true">
                  <i style={{ transform: `scaleX(${pct})` }} />
                </span>
                <span className="hm-small">
                  {progress.xp.toLocaleString()} XP
                  {next ? ` · ${(next.xp - progress.xp).toLocaleString()} to ${next.name}` : ''}
                </span>
              </span>
            </a>
            <DailyCard />
            <AllowanceCard />
          </div>
        </div>

        {/* ----------------------------------------------------------- roads */}
        <section className="hm-section" aria-labelledby="hm-roads">
          <div className="hm-section-head">
            <h2 id="hm-roads">Your four roads</h2>
            <span className="hm-small">
              {cleared} of {total} landmarks
            </span>
          </div>
          <div className="hm-roads" ref={roadsRef}>
            {REGION_ORDER.map((id) => {
              const section = SECTION_BY_ID[id];
              const path = PATH_BY_ID[id];
              const done = path.nodes.filter(
                (n) => progress.zonesCleared[n.id] !== undefined,
              ).length;
              const all = path.nodes.length;
              return (
                <a
                  key={id}
                  href={hrefFor({ name: 'path', section: id })}
                  onClick={() => sfx.select()}
                  className="hm-road"
                  style={{ '--hm-accent': REGIONS[id].color } as CSSProperties}
                >
                  <Art name={`region-${id}`} sizes="240px" className="hm-road-art" />
                  <span className="hm-road-body">
                    <span className="hm-road-name">
                      <i aria-hidden="true" />
                      {section?.name}
                    </span>
                    <span className="hm-road-region">{REGIONS[id].title}</span>
                    <span className="hm-bar" aria-hidden="true">
                      <i style={{ transform: `scaleX(${all ? done / all : 0})` }} />
                    </span>
                    <span className="hm-small">
                      {done === all && all > 0 ? 'Road cleared' : `${done} of ${all} cleared`}
                    </span>
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        {/* ---------------------------------------------------------- bottom */}
        <div className="hm-bottom">
          <section className="hm-card hm-week" aria-labelledby="hm-week">
            <div className="hm-section-head">
              <h2 id="hm-week">This week</h2>
              <span className="hm-small">
                {week.answered} of {week.goal} questions
              </span>
            </div>
            <WeekDots />
            <span className="hm-bar hm-bar-lg" aria-hidden="true">
              <i style={{ transform: `scaleX(${Math.min(1, week.pct)})` }} />
            </span>
            <p className="hm-note">
              {week.pct >= 1
                ? 'Goal met. Anything more this week is ahead of schedule.'
                : `About ${Math.max(5, Math.round(week.goal / 7))} questions a day meets your goal.`}
            </p>
            {rest.length > 0 && (
              <>
                <p className="hm-label mt-6">Then, if you have time</p>
                <ol className="hm-list">
                  {rest.map((step) => (
                    <li key={`${step.kind}-${step.title}`}>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.select();
                          navigate(step.to);
                        }}
                        className="hm-row"
                      >
                        <span className="min-w-0 flex-1 truncate">{step.title}</span>
                        <span className="hm-small">{step.minutes} min</span>
                        <Glyph name="chevronRight" size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>

          <section className="hm-card hm-fix" aria-labelledby="hm-fix">
            <div className="hm-section-head">
              <h2 id="hm-fix">Worth fixing</h2>
              <a href={hrefFor({ name: 'stats' })} className="hm-link">
                All topics
              </a>
            </div>
            {reviewDue > 0 && (
              <a href={hrefFor({ name: 'review' })} className="hm-row hm-row-strong">
                <span className="min-w-0 flex-1">
                  {reviewDue} missed question{reviewDue === 1 ? '' : 's'} due for review
                </span>
                <Glyph name="chevronRight" size={14} />
              </a>
            )}
            {weak.length > 0 ? (
              <ol className="hm-list">
                {weak.map((t) => (
                  <li key={`${t.section}-${t.topic}`}>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.select();
                        navigate({ name: 'drill', section: t.section, topic: t.topic });
                      }}
                      className="hm-row"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{titleCase(t.topic)}</span>
                        <span className="hm-small">
                          {t.correct} of {t.attempts} right
                        </span>
                      </span>
                      <span
                        className="hm-pct"
                        data-tone={t.accuracy < 0.5 ? 'low' : t.accuracy < 0.7 ? 'mid' : 'high'}
                      >
                        {Math.round(t.accuracy * 100)}%
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              reviewDue === 0 && (
                <p className="hm-note">
                  Nothing yet. Once you have answered a few questions in a topic, the ones costing
                  you points show up here.
                </p>
              )
            )}
          </section>
        </div>

        {/* ---------------------------------------------------------- extras */}
        <div className="hm-extras">
          <PlacementPrompt />
          {pendingChapter && (
            <button
              type="button"
              onClick={() => {
                sfx.select();
                navigate({ name: 'path' });
              }}
              className="hm-banner"
            >
              <Art name="wizzy" sizes="56px" className="w-[46px] flex-none select-none" />
              <span className="min-w-0 flex-1">
                <span className="hm-banner-title">Wizzy has a new chapter for you</span>
                <span className="hm-small">{pendingChapter.title}. He is waiting in Study.</span>
              </span>
              <Glyph name="chevronRight" size={15} />
            </button>
          )}
          {isGuest && cloudEnabled && cleared >= 1 && !savePromptHidden && (
            <div className="hm-banner">
              <span className="min-w-0 flex-1">
                <span className="hm-banner-title">
                  {cleared} landmark{cleared === 1 ? '' : 's'} and {progress.xp.toLocaleString()}{' '}
                  XP, saved only in this browser
                </span>
                <span className="hm-small">
                  A free account keeps it safe and carries it to your phone.
                </span>
              </span>
              <span className="flex flex-none gap-2">
                <Button
                  variant="primary"
                  onClick={() => {
                    sfx.select();
                    navigate({ name: 'auth', mode: 'signup' });
                  }}
                >
                  Save my progress
                </Button>
                <Button
                  onClick={() => {
                    sfx.select();
                    writeRaw(SAVE_PROMPT_KEY, '1');
                    setSavePromptHidden(true);
                  }}
                >
                  Not now
                </Button>
              </span>
            </div>
          )}
        </div>
      </Page>
    </div>
  );
}

function Fact({
  label,
  value,
  tone,
  title,
}: {
  label: string;
  value: string;
  tone?: 'warm';
  title?: string;
}) {
  return (
    <div className="hm-fact" data-tone={tone} title={title}>
      <dd className="hm-fact-value">{value}</dd>
      <dt className="hm-small">{label}</dt>
    </div>
  );
}

/* The last seven days as seven dots, today last. A filled dot is a day with
   any answers in it, so a streak is something you can see rather than read. */
function WeekDots() {
  const { progress } = useStore();
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    const key = dayKey(d);
    return {
      key,
      n: progress.tally.daily[key] ?? 0,
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
    };
  });
  return (
    <ol className="hm-days">
      {days.map((d, i) => (
        <li key={d.key} data-on={d.n > 0 || undefined} data-today={i === 6 || undefined}>
          <i aria-hidden="true" />
          <span>{d.label}</span>
          <span className="sr-only">{d.n} questions</span>
        </li>
      ))}
    </ol>
  );
}

/* Offer the placement test, once, and take no for an answer.
 *
 * It appears only while the app genuinely cannot see the student yet — no
 * placement taken and fewer than three answers in any topic, which is the
 * threshold `weakestTopics` uses before it will name one. The moment there is
 * real evidence the prompt is pointless, so it leaves rather than sitting
 * there as a chore. Dismissal is remembered in the same browser-local way as
 * the save-progress nudge, for the same reason. */
const PLACEMENT_PROMPT_KEY = 'act-command:placement-prompt-dismissed';

function PlacementPrompt() {
  const { progress } = useStore();
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(() => readRaw(PLACEMENT_PROMPT_KEY) === '1');

  const hasEvidence = Object.values(progress.tally.topics).some((t) => t.n >= 3);
  if (hidden || progress.diagnostic || hasEvidence) return null;

  return (
    <div className="hm-banner">
      <span className="min-w-0 flex-[1_1_16rem]">
        <span className="hm-banner-title">Not sure where you stand?</span>
        <span className="hm-small">
          A short, untimed placement across all four sections tells your plan where to start.
        </span>
      </span>
      <span className="flex flex-none gap-2">
        <Button
          variant="primary"
          onClick={() => {
            sfx.select();
            navigate({ name: 'diagnostic' });
          }}
        >
          Take placement
        </Button>
        <Button
          onClick={() => {
            sfx.select();
            writeRaw(PLACEMENT_PROMPT_KEY, '1');
            setHidden(true);
          }}
        >
          Not now
        </Button>
      </span>
    </div>
  );
}

/* The ninety-second door.
 *
 * *"There is nothing to do in 90 seconds."* Every other entry point on this
 * screen is a session — a lesson, a ten-question drill, a timed test. This one
 * is five questions and a streak, and it sits above them all because on a bad
 * day it is the only thing a student will actually tap. */
function DailyCard() {
  const { progress } = useStore();
  const navigate = useNavigate();
  const done = dailyDone(progress);

  return (
    <button
      type="button"
      onClick={() => {
        sfx.select();
        navigate({ name: 'daily' });
      }}
      className="hm-card hm-daily"
      data-done={done || undefined}
    >
      <span className="hm-daily-badge" aria-hidden="true">
        {done ? <Glyph name="check" size={22} strokeWidth={2.4} /> : DAILY_SIZE}
      </span>
      <span className="min-w-0 flex-1">
        <span className="hm-label">{done ? 'Daily challenge done' : 'Daily challenge'}</span>
        <span className="hm-daily-title">
          {done ? 'See you tomorrow' : `${DAILY_SIZE} questions, about 90 seconds`}
        </span>
        <span className="hm-small">
          {done ? `${progress.dayStreak} day streak` : dailyBlurb(progress)}
        </span>
      </span>
      {!done && <Glyph name="chevronRight" size={15} className="flex-none" />}
    </button>
  );
}

/* How much of the free day is left. Hidden for Plus. */
function AllowanceCard() {
  const m = useMembership();
  if (!PAYMENTS_ON || m.plus) return null;
  return (
    <a href={hrefFor({ name: 'upgrade' })} className="hm-card hm-allow">
      <span className="hm-label">Free questions today</span>
      <span className="hm-allow-row">
        <span className="hm-allow-num">{m.left}</span>
        <span className="hm-small">of {m.limit} left</span>
      </span>
      <span className="hm-bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${m.left / m.limit})` }} />
      </span>
      <span className="hm-small">
        {m.sealed ? 'Practice opens again at midnight. See Plus' : 'Plus has no daily limit'}
      </span>
    </a>
  );
}
