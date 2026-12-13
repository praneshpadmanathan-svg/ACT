/* Free and Plus.

   Free accounts and guests get FREE_DAILY_LIMIT questions a day, counted from
   the same daily tally the activity chart reads, so a question counts once
   whether it came from a landmark, a drill, Review or the daily challenge.
   When the day's allowance is used, practice seals until midnight and offers
   Plus.

   There is no payment provider yet, so nobody is Plus today. When one is
   connected, `plus` should come from a server-side entitlement that the
   browser can read and never write (the shape of 0003_entitlements.sql is the
   model), not from anything stored in the browser. Until then this check is a
   soft limit: someone who clears their browser storage gets a fresh day. */

import { dayKey } from '@/lib/progress';
import { useContext } from 'react';
import { StoreContext } from '@/lib/store';
import type { Progress } from '@/types';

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

export function membershipFor(p: Progress, plus = false): Membership {
  const used = answeredToday(p);
  const left = plus ? Infinity : Math.max(0, FREE_DAILY_LIMIT - used);
  return { plus, limit: FREE_DAILY_LIMIT, used, left, sealed: !plus && left === 0 };
}

const OPEN: Membership = {
  plus: false,
  limit: FREE_DAILY_LIMIT,
  used: 0,
  left: FREE_DAILY_LIMIT,
  sealed: false,
};

export function useMembership(): Membership {
  const store = useContext(StoreContext);
  /* Outside the store (a component rendered alone) nothing has been counted. */
  return store ? membershipFor(store.progress, false) : OPEN;
}
