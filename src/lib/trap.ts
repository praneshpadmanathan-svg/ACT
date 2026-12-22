/* Trap of the day: one question, the same for everyone, every calendar day.
 *
 * The daily challenge (`daily.ts`) is personal: five questions chosen from
 * your own misses and weak topics, so no two students see the same set. That
 * is right for practice and useless for sharing. A friend sent "can you get
 * today's?" needs to land on the question the sender saw, without an account,
 * an onboarding flow or a download of the whole bank.
 *
 * So this is the other half: a fixed rotation (`virtual:content/traps`), and
 * a day number that walks it. Local calendar day, the same day `dayKey` uses,
 * so the trap turns over at the student's own midnight like every other daily
 * thing in the app (`dayKey` in `progress.ts` counts days the same way).
 */

/** Whole days since 1 Jan 1970 in the visitor's own calendar. Built from the
 *  local date parts rather than `getTime() / 86400000`, which counts UTC days
 *  and would turn the trap over at 6 or 7 PM across most of the US. */
export function localDayNumber(d: Date = new Date()): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Today's question from the rotation, or `undefined` for an empty pool. */
export function pickTrap<T>(pool: readonly T[], d: Date = new Date()): T | undefined {
  if (pool.length === 0) return undefined;
  return pool[localDayNumber(d) % pool.length];
}

/** A short date for the page heading, e.g. "Tue 22 Dec". */
export function trapDateLabel(d: Date = new Date()): string {
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Time until the next trap, e.g. "5 h 12 min". */
export function untilNextTrap(now: Date = new Date()): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(1, Math.round((end.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** What a share says. No score, no claim about other people: just the dare. */
export function trapShareText(correct: boolean): string {
  return correct
    ? 'I dodged today’s ACT math trap on Realm of 36. Can you?'
    : 'Today’s ACT math trap got me. Can you dodge it?';
}

/** The address a share points at: the trap page on this same site. */
export function trapShareUrl(origin: string = window.location.origin): string {
  return `${origin}/#/trap`;
}
