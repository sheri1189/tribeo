import type { Candidate, MatchingResult } from './types';
import { whyFit } from './explain';

type Row = Record<string, unknown>;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Parses a pgvector text literal "[0.1,0.2,…]" */
export function parseVector(v: unknown): number[] | null {
  if (typeof v !== 'string' || v.length < 3) return null;
  const out = v.slice(1, -1).split(',').map(Number);
  return out.every(Number.isFinite) ? out : null;
}

/** Row from `match_pool_candidates` / `admin_get_match_pool` -> Candidate */
export function toCandidate(r: Row): Candidate {
  const traits = ((r.personality as Row | null)?.traits ?? {}) as Row;
  const values = (r.values ?? {}) as Row;
  const avail = (r.availability ?? {}) as Row;
  const slots = ['weekday', 'weekend'].flatMap((d) => arr<string>(avail[d]).map((p) => `${d}:${p}`));
  return {
    id: String(r.id),
    firstName: String(r.first_name ?? ''),
    gender: (r.gender as Candidate['gender']) ?? null,
    age: num(r.age, 30),
    circlePref: (r.circle_pref as Candidate['circlePref']) ?? 'mixed',
    agePrefRange: num(r.age_pref_range, 8),
    languages: arr<string>(r.languages),
    interests: arr<string>(r.interests),
    goals: arr<string>(r.goals),
    traits: { O: num(traits.O, 0.5), C: num(traits.C, 0.5), E: num(traits.E, 0.5), A: num(traits.A, 0.5), N: num(traits.N, 0.5) },
    values: { family: num(values.family, 3), ambition: num(values.ambition, 3), faith: num(values.faith, 3), adventure: num(values.adventure, 3), social: num(values.social, 3) },
    slots,
    embedding: parseVector(r.embedding),
    waitingDays: num(r.waiting_days, 0),
    pastMates: arr<string>(r.past_mates),
    blocked: arr<string>(r.blocked),
    priority: num(r.priority, 0),
  };
}

/** MatchingResult -> payload for `create_circles_from_groups` with per-member "why you fit". */
export function groupsPayload(result: MatchingResult, pool: Candidate[], interestLabel?: (slug: string) => string) {
  const byId = new Map(pool.map((c) => [c.id, c]));
  return result.groups.map((g) => {
    const members = g.memberIds.map((id) => byId.get(id)!);
    return {
      type: g.type,
      score: g.score,
      minPair: g.minPair,
      members: members.map((m) => {
        const w = whyFit(m, members.filter((o) => o.id !== m.id), interestLabel);
        return { user_id: m.id, why_fit: w.why, shared_interests: w.shared };
      }),
    };
  });
}
