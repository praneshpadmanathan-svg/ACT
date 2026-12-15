import { shuffle } from './utils';

/* Draws a timed test's questions the way the real ACT lays them out.
 *
 * English, Reading and Science are passage sections: on the day you read a
 * passage once and answer its whole set before moving on. Drawing questions
 * one at a time from the whole bank gave a Reading section of 18 questions
 * from 18 different passages, so every question meant reading a new one.
 * Here whole passages are taken, in a random order, with their questions
 * kept together in the order they were written. Only the last passage may be
 * cut short, to land on the exact count. Questions with no passage (all of
 * Math) are shuffled singly as before. */
export function drawTestQuestions<Q extends { id: string; passage?: string }>(
  pool: Q[],
  count: number,
  rng: () => number = Math.random,
): Q[] {
  const groups = new Map<string, Q[]>();
  const loose: Q[] = [];
  for (const q of pool) {
    if (!q.passage) loose.push(q);
    else {
      const g = groups.get(q.passage);
      if (g) g.push(q);
      else groups.set(q.passage, [q]);
    }
  }
  if (groups.size === 0) return shuffle(loose, rng).slice(0, count);

  const out: Q[] = [];
  const passages = shuffle([...groups.values()], rng);
  /* Whole passages first, skipping any that would overshoot. */
  for (const g of passages) {
    if (out.length + g.length <= count) out.push(...g);
    if (out.length === count) return out;
  }
  /* Then the start of one more passage to make up the count. */
  for (const g of passages) {
    if (out.includes(g[0]!)) continue;
    out.push(...g.slice(0, count - out.length));
    if (out.length === count) return out;
  }
  return [...out, ...shuffle(loose, rng)].slice(0, count);
}
