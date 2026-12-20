import { describe, expect, it } from 'vitest';
import { FREE_DAILY_LIMIT, PAYMENTS_ON, membershipFor } from './membership';
import { dayKey, emptyProgress } from './progress';

function withToday(n: number) {
  const p = emptyProgress();
  p.tally.daily[dayKey()] = n;
  return p;
}

describe('while Realm of 36 is free', () => {
  it('is off', () => {
    expect(PAYMENTS_ON).toBe(false);
  });
  it('never limits or seals, however many answers', () => {
    const m = membershipFor(withToday(500));
    expect(m.sealed).toBe(false);
    expect(m.left).toBe(Infinity);
    expect(m.plus).toBe(false);
  });
});

describe('free daily limit, if payments are switched back on', () => {
  it('starts the day open', () => {
    const m = membershipFor(emptyProgress(), false, true);
    expect(m.left).toBe(FREE_DAILY_LIMIT);
    expect(m.sealed).toBe(false);
  });
  it('counts down with answers', () => {
    expect(membershipFor(withToday(24), false, true).left).toBe(1);
    expect(membershipFor(withToday(24), false, true).sealed).toBe(false);
  });
  it('seals at the limit and never goes negative', () => {
    expect(membershipFor(withToday(25), false, true).sealed).toBe(true);
    expect(membershipFor(withToday(40), false, true).left).toBe(0);
  });
  it('only counts today', () => {
    const p = emptyProgress();
    p.tally.daily['2000-01-01'] = 99;
    expect(membershipFor(p, false, true).sealed).toBe(false);
  });
  it('never seals Plus', () => {
    expect(membershipFor(withToday(500), true, true).sealed).toBe(false);
  });
});
