/* Which question the Trap of the day page shows on a given date.
 *
 *   node scripts/trap-for-date.mjs 2026-12-29
 *
 * For the Instagram posts: a post that says "today's trap" should show the
 * question the site is showing that day. This repeats the pool rule in
 * `src/content/vitePlugin.ts` and the day pick in `src/lib/trap.ts`; the
 * Vitest suite checks the two agree (see `trap.test.ts`). */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'content');
const read = (f) => JSON.parse(readFileSync(join(CONTENT, f), 'utf8'));
const POOL_SIZE = 120;

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function trapPool() {
  const expansion = read('expansion.json');
  const all = ['English', 'Math', 'Reading', 'Science'].flatMap((f) => [
    ...read(`questions${f}.json`),
    ...expansion.questions[f.toLowerCase()],
  ]);
  return all
    .filter(
      (q) =>
        !q.passage &&
        !q.practiceOnly &&
        q.difficulty !== 'easy' &&
        q.choices.every((c) => (q.why[c.id] ?? '').length > 0),
    )
    .map((q) => ({ q, h: hash(q.id) }))
    .sort((a, b) => a.h - b.h || a.q.id.localeCompare(b.q.id))
    .slice(0, POOL_SIZE)
    .map(({ q }) => q);
}

export function trapForDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const day = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const pool = trapPool();
  return pool[day % pool.length];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const date = process.argv[2] ?? new Date().toISOString().slice(0, 10);
  console.log(JSON.stringify(trapForDate(date), null, 2));
}
