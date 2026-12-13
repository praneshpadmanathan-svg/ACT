import { describe, expect, it } from 'vitest';
import { FREE_DAILY_LIMIT, membershipFor } from './membership';
import { dayKey, emptyProgress } from './progress';

function withToday(n: number) {
  const p = emptyProgress();
  p.tally.daily[dayKey()] = n;
  return p;
}

describe('free daily limit', () => {
  it('starts the day open', () => {
    const m = membershipFor(emptyProgress());
    expect(m.left).toBe(FREE_DAILY_LIMIT);
    expect(m.sealed).toBe(false);
  });
  it('counts down with answers', () => {
    expect(membershipFor(withToday(24)).left).toBe(1);
    expect(membershipFor(withToday(24)).sealed).toBe(false);
  });
  it('seals at the limit and never goes negative', () => {
    expect(membershipFor(withToday(25)).sealed).toBe(true);
    expect(membershipFor(withToday(40)).left).toBe(0);
  });
  it('only counts today', () => {
    const p = emptyProgress();
    p.tally.daily['2000-01-01'] = 99;
    expect(membershipFor(p).sealed).toBe(false);
  });
  it('never seals Plus', () => {
    expect(membershipFor(withToday(500), true).sealed).toBe(false);
  });
});
