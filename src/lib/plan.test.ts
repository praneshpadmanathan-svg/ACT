import { describe, expect, it } from 'vitest';
import { paymentFailing, rowGrantsPlus } from '@/lib/supabase';

const now = Date.parse('2026-12-13T12:00:00Z');
const later = '2027-01-13T12:00:00Z';
const longAgo = '2026-12-01T12:00:00Z';
const yesterday = '2026-12-12T12:00:00Z';

describe('rowGrantsPlus', () => {
  it('is false with no row or a free row', () => {
    expect(rowGrantsPlus(null, now)).toBe(false);
    expect(
      rowGrantsPlus({ plan: 'free', status: 'incomplete', current_period_end: null }, now),
    ).toBe(false);
  });
  it('is true for active, trialing and past_due inside the period', () => {
    for (const status of ['active', 'trialing', 'past_due']) {
      expect(rowGrantsPlus({ plan: 'plus', status, current_period_end: later }, now)).toBe(true);
    }
  });
  it('keeps Plus for a few days past a period end the server has not caught up with', () => {
    expect(
      rowGrantsPlus({ plan: 'plus', status: 'active', current_period_end: yesterday }, now),
    ).toBe(true);
    expect(
      rowGrantsPlus({ plan: 'plus', status: 'active', current_period_end: longAgo }, now),
    ).toBe(false);
  });
  it('is false once canceled, unpaid, incomplete or paused', () => {
    for (const status of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused']) {
      expect(rowGrantsPlus({ plan: 'plus', status, current_period_end: later }, now)).toBe(false);
    }
  });
  it('flags a failing payment only while past_due', () => {
    expect(paymentFailing({ plan: 'plus', status: 'past_due', current_period_end: later })).toBe(
      true,
    );
    expect(paymentFailing({ plan: 'plus', status: 'active', current_period_end: later })).toBe(
      false,
    );
  });
});
