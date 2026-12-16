/** How long group formation takes for large waiting pools (CPU only, nothing touches the database). npm run bench:matching */
import { formGroups } from '../src/features/matching';
import type { Candidate } from '../src/features/matching';
import { mockEmbed } from '../src/lib/embedding';

const interests = ['coffee', 'books', 'basketball', 'travel', 'music', 'cooking', 'photography', 'hiking', 'movies', 'art', 'tech', 'fitness'];
let s = 7;
const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const person = (i: number): Candidate => {
  const mine = [...new Set([0, 1, 2, 3, 4].map(() => interests[Math.floor(r() * 12)]!))];
  return {
    id: `p${i}`, firstName: `P${i}`, gender: i % 2 ? 'man' : 'woman', age: 22 + Math.floor(r() * 15), circlePref: 'mixed', agePrefRange: 8, languages: ['en'],
    interests: mine, goals: ['friends'], traits: { O: r(), C: r(), E: r(), A: r(), N: r() },
    values: { family: 3, ambition: 3, faith: 3, adventure: 3, social: 3 }, slots: ['weekend:evening', 'weekday:evening'],
    embedding: mockEmbed(mine.join(' ')), waitingDays: Math.floor(r() * 20), pastMates: [], blocked: [], priority: 0,
  };
};

for (const n of [60, 200, 500, 1000]) {
  const pool = Array.from({ length: n }, (_, i) => person(i));
  const start = performance.now();
  const { groups, unmatched } = formGroups(pool, { seed: 1 });
  console.log(`pool ${n}: ${groups.length} groups, ${unmatched.length} unmatched, ${((performance.now() - start) / 1000).toFixed(2)}s`);
}
