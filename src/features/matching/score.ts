import type { Candidate, Traits } from './types';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function jaccard<T>(a: T[], b: T[]): number {
  if (!a.length && !b.length) return 0;
  const A = new Set(a);
  let inter = 0;
  for (const x of new Set(b)) if (A.has(x)) inter++;
  return inter / (A.size + new Set(b).size - inter);
}

const intersect = (a: string[], b: string[]) => a.filter((x) => b.includes(x));

// ---- Stage 1: hard filters (pairwise part) -----------------------------------------------------------------------------

/** Never violated: circle type, age bands, shared language, no blocks, no previous shared Circle. */
export function hardCompatible(a: Candidate, b: Candidate): boolean {
  if (a.id === b.id) return false;
  if (a.blocked.includes(b.id) || b.blocked.includes(a.id)) return false;
  if (a.pastMates.includes(b.id) || b.pastMates.includes(a.id)) return false;
  const typeOk = (x: Candidate, y: Candidate) => (x.circlePref === 'women_only' ? y.gender === 'woman' : x.circlePref === 'men_only' ? y.gender === 'man' : true);
  if (!typeOk(a, b) || !typeOk(b, a)) return false;
  const diff = Math.abs(a.age - b.age);
  if (diff > a.agePrefRange || diff > b.agePrefRange) return false;
  if (!a.languages.some((l) => b.languages.includes(l))) return false;
  return true;
}

// ---- Stage 2: pairwise score --------------------------------------------------------------------------------------------

export function interestSim(a: Candidate, b: Candidate): number {
  const tags = jaccard(a.interests, b.interests);
  if (a.embedding && b.embedding && a.embedding.length === b.embedding.length) {
    // Embeddings already include interests + free text; blend a little tag overlap so exact matches count.
    return clamp01(0.7 * clamp01(cosine(a.embedding, b.embedding)) + 0.3 * tags);
  }
  return tags;
}

export function valuesSim(a: Candidate, b: Candidate): number {
  const keys = Object.keys(a.values) as (keyof typeof a.values)[];
  const l1 = keys.reduce((s, k) => s + Math.abs((a.values[k] ?? 3) - (b.values[k] ?? 3)), 0);
  return 1 - l1 / (keys.length * 4); // values are 1–5 => max diff 4 each
}

export function personalityFit(a: Traits, b: Traits): number {
  const similar = 1 - (Math.abs(a.A - b.A) + Math.abs(a.O - b.O)) / 2; // agreeableness & openness: similar
  const complementary = 1 - Math.abs(Math.abs(a.E - b.E) - 0.25) / 0.75; // extraversion: a little difference is good
  return clamp01(0.6 * similar + 0.4 * clamp01(complementary));
}

export function availabilityOverlap(a: Candidate, b: Candidate): number {
  const n = Math.min(a.slots.length, b.slots.length);
  return n ? intersect(a.slots, b.slots).length / n : 0;
}

export function novelty(a: Candidate, b: Candidate): number {
  if (!a.neighborhood || !b.neighborhood) return 0.5;
  return a.neighborhood === b.neighborhood ? 0.2 : 1;
}

export function pairScore(a: Candidate, b: Candidate): number {
  return clamp01(
    0.35 * interestSim(a, b) + 0.2 * valuesSim(a, b) + 0.15 * jaccard(a.goals, b.goals) + 0.15 * personalityFit(a.traits, b.traits) +
      0.1 * availabilityOverlap(a, b) + 0.05 * novelty(a, b),
  );
}

// ---- Stage 3: group scoring --------------------------------------------------------------------------------------------

const std = (xs: number[]) => {
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
};

export function groupType(g: Candidate[]): 'mixed' | 'women_only' | 'men_only' {
  if (g.some((m) => m.circlePref === 'women_only')) return 'women_only';
  if (g.some((m) => m.circlePref === 'men_only')) return 'men_only';
  return 'mixed';
}

/** Spread of extraversion, gender balance (mixed only) and a tight-ish age spread. 0–1. */
export function balanceScore(g: Candidate[]): number {
  const parts: number[] = [clamp01(std(g.map((m) => m.traits.E)) / 0.25)];
  if (groupType(g) === 'mixed') {
    const w = g.filter((m) => m.gender === 'woman').length / g.length;
    parts.push(1 - Math.abs(w - 0.5) * 2);
  }
  parts.push(1 - clamp01(std(g.map((m) => m.age)) / 10));
  return parts.reduce((s, x) => s + x, 0) / parts.length;
}

export function sharedSlots(g: Candidate[]): string[] {
  return g.reduce<string[]>((acc, m, i) => (i === 0 ? [...m.slots] : intersect(acc, m.slots)), []);
}

export type GroupEval = { score: number; mean: number; min: number; minPairs: Map<string, number> };

export function evalGroup(g: Candidate[], cache: PairCache): GroupEval {
  const sums = new Map<string, number>();
  let total = 0, count = 0, min = 1;
  for (let i = 0; i < g.length; i++)
    for (let j = i + 1; j < g.length; j++) {
      const s = cache.get(g[i], g[j]);
      total += s;
      count++;
      if (s < min) min = s;
      sums.set(g[i].id, (sums.get(g[i].id) ?? 0) + (s >= 0.6 ? 1 : 0));
      sums.set(g[j].id, (sums.get(g[j].id) ?? 0) + (s >= 0.6 ? 1 : 0));
    }
  const mean = count ? total / count : 0;
  return { score: 0.5 * mean + 0.3 * (count ? min : 0) + 0.2 * balanceScore(g), mean, min: count ? min : 0, minPairs: sums };
}

export class PairCache {
  private m = new Map<string, number>();
  get(a: Candidate, b: Candidate): number {
    const k = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    let v = this.m.get(k);
    if (v === undefined) {
      v = pairScore(a, b);
      this.m.set(k, v);
    }
    return v;
  }
}
