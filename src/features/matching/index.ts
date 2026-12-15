import type { Candidate, GroupResult, MatchingOptions, MatchingResult } from './types';
import { PairCache, evalGroup, groupType, hardCompatible, sharedSlots } from './score';

export * from './types';
export * from './score';
export { whyFit } from './explain';

/** Deterministic PRNG (mulberry32) so a run is reproducible from its seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RELAX_AFTER_DAYS = 14;
const relaxed = (g: Candidate[]) => g.some((m) => m.waitingDays > RELAX_AFTER_DAYS);

/** Group-level hard constraints. `relax` applies to groups containing someone who has waited > 14 days. */
export function groupValid(g: Candidate[], cache: PairCache, bondNeed = 2): boolean {
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (!hardCompatible(g[i], g[j])) return false;
  const rel = relaxed(g);
  if (sharedSlots(g).length < (rel ? 1 : 2)) return false;
  if (g.filter((m) => m.traits.E < 0.25).length > Math.floor(g.length / 2)) return false; // cap very introverted
  if (g.length >= 4) {
    const bonds = evalGroup(g, cache).minPairs;
    const need = rel ? 1 : bondNeed;
    const thresholdOk = g.every((m) => (bonds.get(m.id) ?? 0) >= need);
    if (!thresholdOk) return false;
  }
  return true;
}

/** Can `c` be added to the partial group without breaking pairwise rules or the shared-availability rule? */
function canAdd(g: Candidate[], c: Candidate): boolean {
  if (!g.every((m) => hardCompatible(m, c))) return false;
  const rel = relaxed([...g, c]);
  return sharedSlots([...g, c]).length >= (rel ? 1 : 2);
}

/**
 * Stage 3: greedy seeding + local-search swaps. Pool is processed by priority then waiting time. Groups smaller than
 * `minGroupSize` are not emitted (those members stay in the pool).
 */
export function formGroups(pool: Candidate[], opts: MatchingOptions = {}): MatchingResult {
  const first = formPass(pool, opts, 2);
  if (first.unmatched.length < (opts.minGroupSize ?? 5)) return first;
  // Second pass for leftovers: everyone still needs at least one strong tie (S >= 0.6) instead of two.
  const left = new Set(first.unmatched);
  const second = formPass(pool.filter((c) => left.has(c.id)), opts, 1);
  return { groups: [...first.groups, ...second.groups], unmatched: second.unmatched };
}

function formPass(pool: Candidate[], opts: MatchingOptions, bondNeed: number): MatchingResult {
  const size = opts.groupSize ?? 6;
  const minSize = opts.minGroupSize ?? 5;
  const iterations = opts.swapIterations ?? 200;
  const rand = rng(opts.seed ?? 1);
  const cache = new PairCache();

  const ordered = [...pool].sort((a, b) => b.priority - a.priority || b.waitingDays - a.waitingDays || (a.id < b.id ? -1 : 1));
  const free = new Map(ordered.map((c) => [c.id, c]));
  const groups: GroupResult[] = [];
  const skipped = new Set<string>();

  for (const seed of ordered) {
    if (!free.has(seed.id) || skipped.has(seed.id)) continue;
    const g: Candidate[] = [seed];
    free.delete(seed.id);
    while (g.length < size) {
      let best: Candidate | null = null;
      let bestScore = -1;
      for (const c of free.values()) {
        if (!canAdd(g, c)) continue;
        const s = evalGroup([...g, c], cache).score;
        if (s > bestScore || (s === bestScore && best && c.id < best.id)) {
          best = c;
          bestScore = s;
        }
      }
      if (!best) break;
      g.push(best);
      free.delete(best.id);
    }

    // local search: swap a member (never the seed) with an unassigned candidate if it improves the score and stays valid
    if (g.length >= minSize) {
      let current = evalGroup(g, cache).score;
      const rest = [...free.values()];
      for (let it = 0; it < iterations && rest.length > 0 && g.length > 1; it++) {
        const gi = 1 + Math.floor(rand() * (g.length - 1));
        const ri = Math.floor(rand() * rest.length);
        const cand = rest[ri];
        const trial = [...g];
        trial[gi] = cand;
        if (!trial.every((m, i) => trial.every((o, j) => i >= j || hardCompatible(m, o)))) continue;
        const sc = evalGroup(trial, cache).score;
        if (sc > current && sharedSlots(trial).length >= (relaxed(trial) ? 1 : 2)) {
          rest[ri] = g[gi];
          g[gi] = cand;
          current = sc;
        }
      }
      for (const m of g) free.delete(m.id);
      for (const r of rest) free.set(r.id, r);
    }

    if (g.length >= minSize && groupValid(g, cache, bondNeed)) {
      const ev = evalGroup(g, cache);
      groups.push({ memberIds: g.map((m) => m.id), score: round(ev.score), minPair: round(ev.min), meanPair: round(ev.mean), type: groupType(g), sharedSlots: sharedSlots(g) });
    } else {
      // Not formable around this seed this run: give everyone but the seed back, keep the seed out for the rest of the run.
      for (const m of g) if (m.id !== seed.id) free.set(m.id, m);
      skipped.add(seed.id);
    }
  }
  const assigned = new Set(groups.flatMap((g) => g.memberIds));
  return { groups, unmatched: ordered.filter((c) => !assigned.has(c.id)).map((c) => c.id) };
}

const round = (x: number) => Math.round(x * 1000) / 1000;

/** Backfill: best candidate for an existing Circle with open seats (same hard rules; returns null if nobody fits). */
export function pickBackfill(members: Candidate[], pool: Candidate[], seed = 1): Candidate | null {
  const cache = new PairCache();
  let best: Candidate | null = null;
  let bestScore = -1;
  for (const c of [...pool].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!members.every((m) => hardCompatible(m, c))) continue;
    if (sharedSlots([...members, c]).length < (relaxed([...members, c]) ? 1 : 2)) continue;
    const s = evalGroup([...members, c], cache).score + (c.priority > 0 ? 0.05 : 0);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  void seed;
  return best;
}
