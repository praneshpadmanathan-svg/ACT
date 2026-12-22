import { describe, expect, it } from 'vitest';
import traps from 'virtual:content/traps';

import { pickTrap } from '../src/lib/trap.ts';
import { trapForDate } from './trap-for-date.mjs';

describe('trap-for-date', () => {
  it('picks the same question the Trap of the day page shows', () => {
    for (const iso of ['2026-12-22', '2027-01-01', '2027-03-15']) {
      const [y, m, d] = iso.split('-').map(Number);
      expect(trapForDate(iso).id).toBe(pickTrap(traps, new Date(y, m - 1, d, 12))?.id);
    }
  });
});
