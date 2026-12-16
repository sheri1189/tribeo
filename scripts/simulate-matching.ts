/* Prints group scores for the 40 demo users (read-only simulation; nothing is written).
   Uses synthetic-but-deterministic profiles when the demo users have no onboarding data. Run: npm run sim:matching */
import { formGroups, whyFit } from '../src/features/matching';
import type { Candidate } from '../src/features/matching';
import { mockEmbed } from '../src/lib/embedding';

const names = ['Emily', 'Michael', 'Jessica', 'David', 'Ashley', 'Christopher', 'Sarah', 'Matthew', 'Lauren', 'Joshua', 'Megan', 'Andrew', 'Olivia', 'Daniel', 'Hannah', 'James', 'Rachel', 'Ryan', 'Samantha', 'Tyler',
  'Abigail', 'Nicholas', 'Madison', 'Brandon', 'Chloe', 'Jacob', 'Natalie', 'Ethan', 'Grace', 'Nathan', 'Victoria', 'Dylan', 'Sophia', 'Caleb', 'Kayla', 'Logan', 'Brooke', 'Mason', 'Allison', 'Connor'];
const interests = ['coffee', 'books', 'basketball', 'travel', 'music', 'cooking', 'photography', 'hiking', 'movies', 'art', 'tech', 'fitness'];
const goals = ['friends', 'accountability', 'hobby', 'city', 'network'];
let s = 42;
const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

const pool: Candidate[] = names.map((name, i) => {
  const mine = [0, 1, 2, 3, 4].map((k) => interests[(i * 3 + k * 2 + Math.floor(r() * 3)) % 12]);
  const uniq = [...new Set(mine)];
  return {
    id: `demo_${i + 1}`, firstName: name, gender: i % 2 ? 'man' : 'woman', age: 24 + Math.floor(r() * 12), circlePref: 'mixed', agePrefRange: 8, languages: ['en', 'ur'],
    interests: uniq, goals: [goals[i % 5], goals[(i + 2) % 5]], traits: { O: r(), C: r(), E: r(), A: 0.4 + r() * 0.6, N: r() },
    values: { family: 1 + Math.floor(r() * 5), ambition: 1 + Math.floor(r() * 5), faith: 1 + Math.floor(r() * 5), adventure: 1 + Math.floor(r() * 5), social: 1 + Math.floor(r() * 5) },
    slots: ['weekday:evening', 'weekend:morning', 'weekend:evening', ...(r() > 0.5 ? ['weekday:afternoon'] : [])], embedding: mockEmbed(uniq.join(' ')), waitingDays: Math.floor(r() * 20),
    pastMates: [], blocked: [], priority: 0,
  };
});

const result = formGroups(pool, { seed: 1 });
console.log(`pool ${pool.length} → ${result.groups.length} groups, ${result.unmatched.length} unmatched (${result.unmatched.map((id) => pool.find((p) => p.id === id)!.firstName).join(', ')})\n`);
result.groups.forEach((g, i) => {
  const members = g.memberIds.map((id) => pool.find((p) => p.id === id)!);
  console.log(`Circle ${i + 1} [${g.type}]  score ${g.score}  mean ${g.meanPair}  weakest link ${g.minPair}  shared slots: ${g.sharedSlots.join(', ')}`);
  members.forEach((m) => console.log(`   ${m.firstName.padEnd(8)} ${whyFit(m, members.filter((o) => o.id !== m.id)).why}`));
});
