import type { Candidate } from './types';

/**
 * "Why you fit" — template fallback (no LLM needed). Uses only data every member has consented to share
 * (interest tags and goals); never ages, gender, availability or free-text.
 */
export function whyFit(me: Candidate, others: Candidate[], interestLabel: (slug: string) => string = (s) => s): { why: string; shared: string[] } {
  const counts = new Map<string, number>();
  for (const o of others) for (const i of o.interests) if (me.interests.includes(i)) counts.set(i, (counts.get(i) ?? 0) + 1);
  const shared = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k]) => k);
  const top = shared.slice(0, 2).map(interestLabel);
  const goalMatch = others.filter((o) => o.goals.some((g) => me.goals.includes(g))).length;
  let why: string;
  if (top.length === 2) why = `You and your Circle share a love of ${top[0]} and ${top[1]}.`;
  else if (top.length === 1) why = `${top[0]} is something you and your Circle have in common.`;
  else why = 'Your Circle was chosen for how well your personalities and routines fit together.';
  if (goalMatch >= 2) why += ' Most of you are looking for the same thing from a Circle.';
  return { why, shared: shared.slice(0, 5) };
}
