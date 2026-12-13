/* Plus: what it adds, and the button that opens Stripe Checkout. Payment is
   handled entirely on Stripe's page; the app only learns the result when the
   webhook writes the account's entitlement row. Until Stripe is set up the
   button says so plainly rather than pretending to charge anyone. */

import { useEffect, useState } from 'react';
import { Page } from '@/components/Shell';
import { Button, SectionHeading } from '@/components/ui';
import { Glyph } from '@/components/Icon';
import { FREE_DAILY_LIMIT, refreshPlan, useMembership, usePlanRow } from '@/lib/membership';
import { hrefFor, navigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import {
  openBillingPortal,
  paymentFailing,
  startCheckout,
  type BillingResult,
} from '@/lib/supabase';

type Note = '' | 'working' | 'not_configured' | 'failed' | 'success' | 'cancelled' | 'pending';

const NOTES: Record<Exclude<Note, ''>, string> = {
  working: 'Opening secure checkout…',
  not_configured:
    "Payments aren't switched on yet, so nothing was charged. Plus will open here as soon as they are.",
  failed: "Checkout didn't open. Nothing was charged; try again in a moment.",
  success: "Payment received. Welcome to Plus: today's limit is lifted.",
  pending: 'Payment received. Plus is being switched on; this page updates by itself.',
  cancelled: 'Checkout was cancelled, so nothing was charged.',
};

function checkoutParam(): string | null {
  const q = window.location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get('checkout') : null;
}

const ROWS: { label: string; free: string; plus: string }[] = [
  { label: 'Questions a day', free: String(FREE_DAILY_LIMIT), plus: 'No limit' },
  { label: 'Landmarks, guardians and the Library', free: 'Yes', plus: 'Yes' },
  { label: 'Review queue and daily challenge', free: 'Yes', plus: 'Yes' },
  { label: 'Single-section timed tests', free: 'Within the daily limit', plus: 'Yes' },
  { label: 'Full four-section timed tests', free: 'No', plus: 'Yes' },
  { label: 'Score reports after every test', free: 'Yes', plus: 'Yes' },
];

export function UpgradeScreen() {
  const m = useMembership();
  const row = usePlanRow();
  const { isGuest } = useStore();
  const failing = m.plus && paymentFailing(row);
  const endsOn =
    m.plus && row?.cancel_at_period_end && row.current_period_end
      ? new Date(row.current_period_end).toLocaleDateString(undefined, {
          month: 'long',
          day: 'numeric',
        })
      : null;
  const [note, setNote] = useState<Note>(() => {
    const c = checkoutParam();
    return c === 'success' ? 'pending' : c === 'cancelled' ? 'cancelled' : '';
  });

  /* Back from Stripe: the webhook usually lands within a second or two, so
     ask the server a few times before settling. */
  useEffect(() => {
    if (note !== 'pending' || m.plus) return;
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      void refreshPlan();
      if (tries >= 10) window.clearInterval(id);
    }, 2000);
    return () => window.clearInterval(id);
  }, [note, m.plus]);

  const go = async (call: () => Promise<BillingResult>) => {
    setNote('working');
    const r = await call();
    if (r.ok) {
      window.location.assign(r.url);
      return;
    }
    if (r.reason === 'not_signed_in') {
      navigate({ name: 'auth', mode: 'signup' });
      return;
    }
    if (r.reason === 'already_plus') {
      await refreshPlan();
      setNote('success');
      return;
    }
    setNote(r.reason);
  };

  return (
    <Page className="up">
      <SectionHeading
        eyebrow={m.plus ? 'You have Plus' : `${m.used} of ${m.limit} free questions used today`}
        title="ACT Command Plus"
        detail="Keep climbing as far as you want each day, and sit full practice tests under real timing."
        scene="summit"
      />

      <div className="up-grid">
        <div className="hm-card up-plan">
          <span className="hm-label">{m.plus ? 'Included' : 'Your plan'}</span>
          <span className="up-plan-title">Free</span>
          <span className="hm-small">
            {FREE_DAILY_LIMIT} questions a day, everything else open.
          </span>
        </div>
        <div className="hm-card up-plan up-plan-plus">
          <span className="hm-label">{m.plus ? 'Your plan' : 'Upgrade'}</span>
          <span className="up-plan-title">Plus</span>
          <span className="hm-small">No daily limit, and full four-section tests.</span>
          {failing && (
            <p className="up-note up-warn" role="alert">
              Your last payment didn't go through. Update your card to keep Plus; Stripe will try
              again in the meantime.
            </p>
          )}
          {endsOn && !failing && (
            <p className="up-note" role="status">
              Plus is set to end on {endsOn}. You can turn it back on from Manage subscription.
            </p>
          )}
          {m.plus ? (
            <Button
              variant={failing ? 'primary' : 'ghost'}
              size="lg"
              className="mt-5"
              disabled={note === 'working'}
              onClick={() => void go(openBillingPortal)}
            >
              {failing ? 'Update card' : 'Manage subscription'}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              className="mt-5"
              disabled={note === 'working'}
              onClick={() => void go(startCheckout)}
            >
              {isGuest ? 'Create an account to upgrade' : 'Upgrade to Plus'}
              <Glyph name="chevronRight" size={15} strokeWidth={2} />
            </Button>
          )}
          {note && (
            <p className="up-note" role="status">
              {NOTES[note === 'pending' && m.plus ? 'success' : note]}
            </p>
          )}
        </div>
      </div>

      <div className="hm-section-head pg-gap">
        <h2>What each plan includes</h2>
      </div>
      <div className="up-table" role="table" aria-label="Free and Plus compared">
        <div className="up-row up-row-head" role="row">
          <span role="columnheader">Feature</span>
          <span role="columnheader">Free</span>
          <span role="columnheader">Plus</span>
        </div>
        {ROWS.map((r) => (
          <div key={r.label} className="up-row" role="row">
            <span role="cell">{r.label}</span>
            <span role="cell">{r.free}</span>
            <span role="cell" className="up-yes">
              {r.plus}
            </span>
          </div>
        ))}
      </div>

      <p className="hm-small mt-6">
        Plans are subject to the{' '}
        <a className="hm-link" href={hrefFor({ name: 'terms' })}>
          Terms
        </a>{' '}
        and the{' '}
        <a className="hm-link" href={hrefFor({ name: 'privacy' })}>
          Privacy notice
        </a>
        .
      </p>
    </Page>
  );
}
