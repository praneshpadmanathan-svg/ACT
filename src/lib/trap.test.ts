import { describe, expect, it } from 'vitest';
import traps from 'virtual:content/traps';

import { localDayNumber, pickTrap, trapShareUrl, untilNextTrap } from './trap';

describe('trap of the day', () => {
  it('has a pool of standalone questions that explain every choice', () => {
    expect(traps.length).toBeGreaterThanOrEqual(60);
    for (const q of traps) {
      expect(q.passage).toBeUndefined();
      expect(q.difficulty).not.toBe('easy');
      for (const c of q.choices) expect(q.why[c.id]?.length).toBeGreaterThan(0);
    }
    expect(new Set(traps.map((q) => q.id)).size).toBe(traps.length);
  });

  it('is the same question all day and changes at local midnight', () => {
    const morning = new Date(2026, 11, 22, 0, 5);
    const night = new Date(2026, 11, 22, 23, 55);
    const tomorrow = new Date(2026, 11, 23, 0, 5);
    expect(pickTrap(traps, morning)).toBe(pickTrap(traps, night));
    expect(pickTrap(traps, tomorrow)).not.toBe(pickTrap(traps, night));
    expect(localDayNumber(tomorrow)).toBe(localDayNumber(night) + 1);
  });

  it('copes with an empty pool', () => {
    expect(pickTrap([], new Date())).toBeUndefined();
  });

  it('counts down to midnight and links to the trap page', () => {
    expect(untilNextTrap(new Date(2026, 11, 22, 21, 30))).toBe('2 h 30 min');
    expect(untilNextTrap(new Date(2026, 11, 22, 23, 50))).toBe('10 min');
    expect(trapShareUrl('https://example.test')).toBe('https://example.test/#/trap');
  });
});
