/* Settings — everything you change about the app, on one page.

   These controls used to live in the right-hand column of the profile, which
   made the one screen that answers "how am I doing" also the screen that holds
   sign-out, theme, reading width and delete-my-account. Two different jobs
   sharing a scroll: the progress you came to look at kept getting pushed under
   a form. Progress is now yours — rank, XP, the ladder, achievements, what you
   have answered — and this is the machinery, plus the one thing that looks
   like progress and is not: the traveller you pick. */

import { FREE_DAILY_LIMIT, PAYMENTS_ON, useMembership, usePlanRow } from '@/lib/membership';
import { useState } from 'react';
import { hrefFor, useNavigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import { cloudEnabled, paymentFailing } from '@/lib/supabase';
import { downloadProgress } from '@/lib/exportData';
import { cx } from '@/lib/utils';
import { Page } from '@/components/Shell';
import { Button, SectionHeading } from '@/components/ui';
import { Glyph } from '@/components/Icon';
import { DateField } from '@/components/fields';
import { HoldButton, ProgressButton, type ProgressState } from '@/components/Craft';
import { DiagnosticsPanel, DisplaySettings } from '@/components/Settings';
import { HeroChooser } from '@/game/HeroChooser';

export function SettingsScreen() {
  const thisYear = new Date().getFullYear();
  const membership = useMembership();
  const planRow = usePlanRow();
  const failing = membership.plus && paymentFailing(planRow);
  const navigate = useNavigate();
  const {
    progress,
    playerName,
    isGuest,
    syncing,
    lastSyncError,
    signOut,
    syncNow,
    updateProgress,
    resetEverything,
    deleteAccount,
  } = useStore();

  const [erasing, setErasing] = useState(false);
  const [eraseError, setEraseError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ProgressState>('idle');

  return (
    <Page>
      <SectionHeading eyebrow="Your account" title="Settings" scene="lake" />

      {/* your test — the two things the whole app paces itself against, so
          they come first and nothing else on the page is about the ACT. */}
      <div className="panel mb-6 p-6 sm:p-7">
        <h2 className="heading mb-5 text-[1.125rem] text-parchment">Your test</h2>

        {/* A group, not a <label>. A label forwards clicks on its text to the
            first control inside it, so tapping the words "Target score"
            quietly set the target to 24. */}
        <div role="group" aria-labelledby="settings-target" className="mb-5">
          <span
            id="settings-target"
            className="mb-2 block font-script text-[10px] uppercase tracking-[0.14em] text-ink-faint"
          >
            Target score
          </span>
          <div className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
            {[24, 27, 30, 33, 36].map((score) => (
              <button
                key={score}
                type="button"
                aria-pressed={progress.targetScore === score}
                onClick={() => updateProgress((p) => ({ ...p, targetScore: score }))}
                className={cx(
                  'num rounded-lg border-2 px-2 py-2 text-[19px] transition-colors sm:px-4',
                  progress.targetScore === score
                    ? 'border-gilt bg-gilt text-[#2a2000]'
                    : 'border-leather-700 bg-leather-800 text-parchment-dim hover:border-gold-deep',
                )}
              >
                {score}
              </button>
            ))}
          </div>
        </div>

        {/* Onboarding promises this can be changed later, so it has to be
            changeable later. Clearing it stops the countdown rather than
            leaving a date that has quietly gone by. */}
        <div role="group" aria-labelledby="settings-date">
          <span
            id="settings-date"
            className="mb-2 block font-script text-[10px] uppercase tracking-[0.14em] text-ink-faint"
          >
            Test date
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[15rem] flex-1">
              <DateField
                value={progress.profile?.testDate ?? ''}
                onChange={(iso) =>
                  updateProgress((p) => ({
                    ...p,
                    profile: p.profile ? { ...p.profile, testDate: iso || null } : p.profile,
                  }))
                }
                fromYear={thisYear}
                toYear={thisYear + 2}
                ariaPrefix="Test date"
              />
            </div>
            {progress.profile?.testDate && (
              <Button
                variant="ghost"
                onClick={() =>
                  updateProgress((p) => ({
                    ...p,
                    profile: p.profile ? { ...p.profile, testDate: null } : p.profile,
                  }))
                }
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* traveller — moved here from the progress screen. It sat between the
          rank ladder and the achievement wall, which put a preference control
          in the middle of a record of work. Nothing about it is progress:
          there are no unlocks, nothing is earned, and you set it once. It
          belongs next to theme and reading width, which are the other things
          you pick about how the app looks. */}
      <div className="panel mb-6 p-6 sm:p-7">
        <h2 className="heading mb-1.5 text-[1.125rem] text-parchment">Your traveler</h2>
        <p className="mb-5 text-[13px] leading-relaxed text-ink-faint">
          Nothing here is locked and nothing has to be earned. Pick whoever you want to be on the
          road; you can change it whenever you like.
        </p>
        <HeroChooser />
      </div>

      {/* display, reading and accessibility */}
      <DisplaySettings />

      {/* account and data */}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <div className="panel p-6 sm:p-7">
          <h2 className="heading mb-4 text-[1.125rem] text-parchment">Account</h2>

          {isGuest ? (
            <>
              <p className="mb-3 text-[13px] leading-relaxed text-ink-faint">
                {cloudEnabled
                  ? 'You are playing without an account, so progress lives in this browser only — clearing your browser data would end the journey. An account carries it to your phone.'
                  : 'This deployment has no account server, so progress saves to this browser only.'}
              </p>
              {cloudEnabled && (
                <Button
                  variant="primary"
                  onClick={() => navigate({ name: 'auth', mode: 'signup' })}
                >
                  Save my progress
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="mb-3 text-[13px] leading-relaxed text-ink-faint">
                Logged in as <b className="text-parchment">{playerName}</b>. Your progress syncs to
                every device you log in on.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="ghost" onClick={() => void syncNow()} disabled={syncing}>
                  {syncing ? 'Syncing…' : 'Sync now'}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    void signOut();
                    navigate({ name: 'landing' });
                  }}
                >
                  Log out
                </Button>
              </div>
            </>
          )}

          {lastSyncError && (
            <p className="mt-3 rounded-lg border-2 border-blood/40 bg-blood/10 px-3 py-2 text-[12px] leading-snug text-blood-text">
              {lastSyncError}
            </p>
          )}
        </div>

        {/* Your data, on your terms — and export sits beside delete on
            purpose, so erasing everything is never the only way out. */}
        <div className="panel p-6 sm:p-7">
          <h2 className="heading mb-4 text-[1.125rem] text-parchment">Your data</h2>
          {/* Button to progress: the button becomes a bar while the file is
              put together, then shows a check once the download starts. */}
          <ProgressButton
            variant="ghost"
            state={exporting}
            workingLabel="Preparing file"
            doneLabel="Downloaded"
            onClick={() => {
              setExporting('working');
              const started = performance.now();
              /* One frame first, so the bar is on screen before the work
                 blocks the thread, and a short floor so it never flickers. */
              requestAnimationFrame(() => {
                downloadProgress(progress, isGuest ? undefined : { name: playerName });
                const wait = Math.max(0, 700 - (performance.now() - started));
                window.setTimeout(() => {
                  setExporting('done');
                  window.setTimeout(() => setExporting('idle'), 1600);
                }, wait);
              });
            }}
          >
            Download everything
            <Glyph name="chevronDown" size={14} strokeWidth={2} className="-mr-1" />
          </ProgressButton>
          <p className="mt-2.5 text-[12px] leading-relaxed text-ink-faint">
            A file with all of it — XP, accuracy by topic, test results, achievements.
          </p>
        </div>
      </div>

      {PAYMENTS_ON && (
        <a href={hrefFor({ name: 'upgrade' })} className="panel set-plan mb-6">
          <span className="min-w-0">
            <span className="hm-label">Your plan</span>
            <span className="set-plan-title">{membership.plus ? 'Plus' : 'Free'}</span>
            <span className="hm-small">
              {failing
                ? "Your last payment didn't go through. Update your card to keep Plus."
                : membership.plus
                  ? 'No daily limit, and full four-section tests. Manage or cancel from here.'
                  : `${FREE_DAILY_LIMIT} questions a day. Plus removes the limit and adds full timed tests.`}
            </span>
          </span>
          <span className="btn btn-primary">
            {failing ? 'Update card' : membership.plus ? 'Manage' : 'See Plus'}
          </span>
        </a>
      )}

      {/* The explainer was reachable from the landing page and nowhere else,
          which means the moment you actually have the question — mid-way
          through, looking at a number you do not trust — you are on a screen
          with no way to it. */}
      <div className="panel mb-6 flex flex-wrap items-center gap-x-5 gap-y-2 p-5">
        <span className="font-script text-[10px] uppercase tracking-[0.14em] text-ink-faint">
          Questions about the app
        </span>
        <a
          href={hrefFor({ name: 'faq' })}
          className="font-read text-[13.5px] text-parchment-dim underline underline-offset-4 transition-colors hover:text-parchment"
        >
          What the ACT is, how accurate the score is, what’s free
        </a>
        <a
          href={hrefFor({ name: 'privacy' })}
          className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline underline-offset-4 transition-colors hover:text-parchment [@media(pointer:coarse)]:min-h-11"
        >
          Privacy
        </a>
        <a
          href={hrefFor({ name: 'terms' })}
          className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline underline-offset-4 transition-colors hover:text-parchment [@media(pointer:coarse)]:min-h-11"
        >
          Terms
        </a>
        <a
          href={hrefFor({ name: 'cookies' })}
          className="inline-flex items-center font-read text-[13.5px] text-parchment-dim underline underline-offset-4 transition-colors hover:text-parchment [@media(pointer:coarse)]:min-h-11"
        >
          Cookies
        </a>
        {/* The landing page and the FAQ carry this, but a returning student may
            never see either again; this is the one page they are sure to open. */}
        <p className="w-full font-read text-[12.5px] leading-relaxed text-ink-faint">
          Not affiliated with, endorsed by, or connected to ACT Education Corp. (formerly ACT,
          Inc.). “ACT” is its registered trademark.
        </p>
      </div>

      {/* danger zone */}
      <div className="panel mb-6 border-blood/40 p-6">
        <h2 className="heading mb-3 text-[1.125rem] text-blood-text">Danger zone</h2>
        <p className="mb-4 text-[13px] leading-relaxed text-ink-faint">
          Deletes all XP, answers, cleared landmarks and test results
          {isGuest ? ' from this browser' : ', on every device and in the cloud'}. This cannot be
          undone — download your data first if you want to keep a copy.
        </p>
        <div className="flex flex-wrap gap-2.5">
          {/* Hold to confirm in place of a pop-up: the fill sweeping across
              the button is the "are you sure", and letting go is the "no". */}
          <HoldButton
            disabled={erasing}
            hint={
              isGuest
                ? 'Press and hold for about a second to delete all progress on this device. This cannot be undone.'
                : 'Press and hold for about a second to delete all progress everywhere, including the cloud copy. Your account stays. This cannot be undone.'
            }
            onConfirm={() => {
              setEraseError(null);
              setErasing(true);
              void resetEverything().then((result) => {
                if (!result.ok) {
                  setEraseError(result.error ?? 'Could not reset progress.');
                  setErasing(false);
                }
              });
            }}
          >
            Hold to reset progress
          </HoldButton>

          {!isGuest && (
            <Button
              variant="danger"
              disabled={erasing}
              onClick={() => {
                /* Two prompts, because this one takes the account with it and
                   there is no undo, no grace period and no copy kept. */
                if (!window.confirm('Delete your account and all of your progress?')) return;
                if (
                  !window.confirm(
                    'Last check — this is permanent. Your account, your email and every bit of progress will be erased and cannot be recovered.',
                  )
                ) {
                  return;
                }
                setEraseError(null);
                setErasing(true);
                void deleteAccount().then((result) => {
                  if (!result.ok) {
                    setEraseError(result.error ?? 'Could not delete the account.');
                    setErasing(false);
                  }
                });
              }}
            >
              {erasing ? 'Deleting…' : 'Delete my account'}
            </Button>
          )}
        </div>

        {eraseError && (
          <p className="mt-3 rounded-lg border-2 border-blood/40 bg-blood/10 px-3 py-2 text-[12px] leading-snug text-blood-text">
            {eraseError}
          </p>
        )}
      </div>

      {/* Last on the page on purpose: nobody goes looking for this until
          something has already gone wrong, and it is the only block here that
          is addressed to us rather than to the student. */}
      <DiagnosticsPanel />
    </Page>
  );
}
