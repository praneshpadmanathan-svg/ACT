import { describe, expect, it } from 'vitest';
import { rowGrantsPlus } from '@/lib/supabase';

const now = Date.parse('2026-12-13T12:00:00Z');
const later = '2027-01-13T12:00:00Z';
const earlier = '2026-12-01T12:00:00Z';

describe('rowGrantsPlus', () => {
  it('is false with no row or a free row', () => {
    expect(rowGrantsPlus(null, now)).toBe(false);
    expect(rowGrantsPlus({ plan: 'free', status: 'active', current_period_end: later }, now)).toBe(
      false,
    );
  });
  it('is true for an active, trialing or retrying subscription inside its period', () => {
    for (const status of ['active', 'trialing', 'past_due']) {
      expect(rowGrantsPlus({ plan: 'plus', status, current_period_end: later }, now)).toBe(true);
    }
  });
  it('is false once the paid period has ended', () => {
    expect(
      rowGrantsPlus({ plan: 'plus', status: 'active', current_period_end: earlier }, now),
    ).toBe(false);
  });
  it('keeps Plus after cancelling until the paid period ends', () => {
    expect(
      rowGrantsPlus({ plan: 'plus', status: 'canceled', current_period_end: later }, now),
    ).toBe(true);
    expect(
      rowGrantsPlus({ plan: 'plus', status: 'canceled', current_period_end: earlier }, now),
    ).toBe(false);
  });
  it('is false for incomplete or expired', () => {
    for (const status of ['incomplete', 'expired']) {
      expect(rowGrantsPlus({ plan: 'plus', status, current_period_end: later }, now)).toBe(false);
    }
  });
});
