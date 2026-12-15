/* Free and Plus.

   Free accounts and guests get FREE_DAILY_LIMIT questions a day, counted from
   the same daily tally the activity chart reads, so a question counts once
   whether it came from a landmark, a drill, Review or the daily challenge.
   When the day's allowance is used, practice seals until midnight and offers
   Plus.

   Plus comes from the account's `entitlements` row, which only the Stripe
   webhook can write (migration 0008, supabase/functions/stripe-webhook). The
   browser keeps a copy so the app does not flash the free limit on every
   load, but the copy is only ever refreshed from the server. The question
   bank lives in the browser, so the daily limit itself is enforced here, not
   on the server: someone determined to get around it can, and the honest
   thing is to keep it as a gentle limit rather than pretend otherwise. */

import { useContext, useEffect, useSyncExternalStore } from 'react';
import { dayKey } from '@/lib/progress';
import { StoreContext } from '@/lib/store';
import { fetchPlan, rowGrantsPlus, supabase, type PlanRow } from '@/lib/supabase';
import type { Progress } from '@/types';

/* The switch for the whole paid plan. Off: ACT Command is completely free,
   with no daily limit, no Plus and no upgrade prompts anywhere, and the
   Stripe functions are never called. The code for Plus stays so it can be
   turned back on by setting this to true. Off since 13 December 2026. */
export const PAYMENTS_ON = false;

export const FREE_DAILY_LIMIT = 25;

export function answeredToday(p: Progress): number {
  return p.tally.daily[dayKey()] ?? 0;
}

export interface Membership {
  plus: boolean;
  limit: number;
  used: number;
  left: number;
  sealed: boolean;
}

export function membershipFor(p: Progress, plus = false, paymentsOn = PAYMENTS_ON): Membership {
  const used = answeredToday(p);
  if (!paymentsOn) return { plus: false, limit: Infinity, used, left: Infinity, sealed: false };
  const left = plus ? Infinity : Math.max(0, FREE_DAILY_LIMIT - used);
  return { plus, limit: FREE_DAILY_LIMIT, used, left, sealed: !plus && left === 0 };
}

/* --------------------------------------------------------- the plan, shared */

const CACHE_KEY = 'act-command:plan:v1';

function readCache(): PlanRow | null {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as PlanRow) : null;
  } catch {
    return null;
  }
}

let row: PlanRow | null = readCache();
const listeners = new Set<() => void>();
let started = false;
let inflight: Promise<void> | null = null;

function set(next: PlanRow | null) {
  row = next;
  try {
    if (next) localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    /* storage full or blocked: the in-memory copy still works */
  }
  listeners.forEach((l) => l());
}

/** Read the plan from the server again. Called on sign-in, on focus and
 *  after returning from Stripe. */
export function refreshPlan(): Promise<void> {
  if (!PAYMENTS_ON || !supabase) return Promise.resolve();
  inflight ??= fetchPlan()
    .then(set)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

function start() {
  if (started || !PAYMENTS_ON || !supabase) return;
  started = true;
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') set(null);
    else if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') void refreshPlan();
  });
  window.addEventListener('focus', () => void refreshPlan());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePlanRow(): PlanRow | null {
  useEffect(start, []);
  return useSyncExternalStore(
    subscribe,
    () => row,
    () => null,
  );
}

export function useMembership(): Membership {
  const store = useContext(StoreContext);
  const plan = usePlanRow();
  const plus = !store?.isGuest && rowGrantsPlus(plan);
  /* Outside the store (a component rendered alone) nothing has been counted. */
  if (!store || !PAYMENTS_ON) {
    if (store) return membershipFor(store.progress);
    return { plus, limit: FREE_DAILY_LIMIT, used: 0, left: FREE_DAILY_LIMIT, sealed: false };
  }
  return membershipFor(store.progress, plus);
}
