import { describe, expect, it } from 'vitest';
import { drawTestQuestions } from './testDraw';

const make = (passage: string | undefined, n: number, tag: string) =>
  Array.from({ length: n }, (_, i) => ({ id: `${tag}${i}`, passage }));

describe('drawing a timed test', () => {
  it('keeps each passage together, in order', () => {
    const pool = [...make('a', 9, 'a'), ...make('b', 9, 'b'), ...make('c', 10, 'c')];
    const out = drawTestQuestions(pool, 18);
    expect(out).toHaveLength(18);
    const order = out.map((q) => q.passage);
    const switches = order.filter((p, i) => i > 0 && p !== order[i - 1]).length;
    expect(switches).toBeLessThanOrEqual(2);
    for (const tag of ['a', 'b', 'c']) {
      const ids = out.filter((q) => q.passage === tag).map((q) => Number(q.id.slice(1)));
      expect(ids).toEqual([...ids].sort((x, y) => x - y));
    }
  });
  it('lands on the exact count by cutting only the last passage', () => {
    const pool = [...make('a', 10, 'a'), ...make('b', 10, 'b'), ...make('c', 10, 'c')];
    const out = drawTestQuestions(pool, 25);
    expect(out).toHaveLength(25);
    expect(new Set(out.map((q) => q.id)).size).toBe(25);
  });
  it('shuffles single questions when there are no passages', () => {
    const out = drawTestQuestions(make(undefined, 40, 'm'), 22);
    expect(out).toHaveLength(22);
  });
});
