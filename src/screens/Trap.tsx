/* Trap of the day: the page a shared link and the Instagram bio land on.
 *
 * One question, the same for everyone today, answerable by a stranger who has
 * never opened the app. It is an open route, like the landing page and the
 * FAQ, because the whole point is a friend saying "try this" and the friend
 * getting the question rather than a sign-up form.
 *
 * Nothing here touches the store, for the same reason the landing sample does
 * not: answering a question you were dared to try must not enrol you in a
 * review schedule. The only things it does after the reveal are offer to pass
 * the dare on and offer the real thing.
 */

import { useState } from 'react';

import traps from 'virtual:content/traps';
import { TryQuestion } from '@/components/TryQuestion';
import { Glyph } from '@/components/Icon';
import { Art } from '@/components/Art';
import { Button } from '@/components/ui';
import { useNavigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import { sfx } from '@/lib/sfx';
import { pickTrap, trapDateLabel, trapShareText, trapShareUrl, untilNextTrap } from '@/lib/trap';

type ShareState = 'idle' | 'copied' | 'failed';

async function share(correct: boolean): Promise<ShareState | 'shared'> {
  const text = trapShareText(correct);
  const url = trapShareUrl();
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Trap of the day', text, url });
      return 'shared';
    } catch {
      /* Dismissing the share sheet throws too. That is not a failure worth
         a message, and falling through to the clipboard would surprise. */
      return 'idle';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function TrapScreen() {
  const navigate = useNavigate();
  const { continueAsGuest, hasStarted, progress } = useStore();
  const [shared, setShared] = useState<ShareState>('idle');
  const today = new Date();
  const question = pickTrap(traps, today);

  const begin = () => {
    sfx.achieve();
    if (!hasStarted) continueAsGuest();
    navigate({ name: progress.profile ? 'home' : 'onboarding' });
  };

  return (
    <div className="relative isolate min-h-dvh">
      <Art
        name="camp-bg"
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full select-none object-cover opacity-60"
      />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-leather-950/90" />

      <main className="mx-auto w-full max-w-[52rem] px-4 py-12 sm:px-6 sm:py-16">
        <button
          type="button"
          onClick={() => {
            sfx.select();
            navigate({ name: hasStarted ? 'home' : 'landing' });
          }}
          className="mb-6 inline-flex min-h-11 items-center gap-1.5 font-script text-[12px] uppercase tracking-[0.16em] text-ink-faint transition-colors hover:text-parchment"
        >
          <Glyph name="arrowLeft" size={13} strokeWidth={2} />
          {hasStarted ? 'Back' : 'Realm of 36'}
        </button>

        <header className="mb-6">
          <span className="font-script text-[12px] uppercase tracking-[0.16em] text-gold">
            Trap of the day · {trapDateLabel(today)}
          </span>
          <h1 className="mt-2 font-heading text-[clamp(1.6rem,4vw,2.1rem)] font-semibold leading-tight text-parchment-light">
            One question. One tempting wrong answer.
          </h1>
          <p className="mt-3 font-read text-[1.02rem] leading-relaxed text-parchment-dim">
            Same question for everyone today. Pick before you think too hard, then see why each
            wrong answer catches people. A new one opens in {untilNextTrap(today)}.
          </p>
        </header>

        {question ? (
          <TryQuestion
            question={question}
            label="Trap of the day answers"
            after={(correct) => (
              <div className="grid gap-4">
                <p className="font-read text-[15px] leading-relaxed text-parchment-dim">
                  <b className={correct ? 'text-woods-text' : 'text-blood-text'}>
                    {correct ? 'You dodged it.' : 'It got you.'}
                  </b>{' '}
                  {correct
                    ? 'Know someone who would fall for it?'
                    : 'Now you know the trap, which is the useful part.'}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      sfx.select();
                      void share(correct).then((result) => {
                        if (result !== 'shared') setShared(result);
                      });
                    }}
                  >
                    Dare a friend
                  </Button>
                  <Button variant="ghost" size="lg" onClick={begin}>
                    {hasStarted ? 'Back to practice' : 'Practice free'}
                  </Button>
                </div>
                <p aria-live="polite" className="font-read text-[13.5px] text-parchment-dim">
                  {shared === 'copied' && 'Link copied. Paste it anywhere.'}
                  {shared === 'failed' && `Copy this link: ${trapShareUrl()}`}
                </p>
              </div>
            )}
          />
        ) : (
          <p className="font-read text-parchment-dim">Today's trap is not ready yet.</p>
        )}
      </main>
    </div>
  );
}
