import { formGroups, hardCompatible, pairScore, groupValid, pickBackfill, whyFit, PairCache, rng } from '..';
import type { Candidate } from '../types';

let n = 0;
const make = (o: Partial<Candidate> = {}): Candidate => ({
  id: `u${String(++n).padStart(3, '0')}`, firstName: `U${n}`, gender: n % 2 ? 'woman' : 'man', age: 26 + (n % 6), circlePref: 'mixed', agePrefRange: 8,
  languages: ['en'], interests: ['coffee', 'books', 'travel', 'music', 'art'], goals: ['friends'],
  traits: { O: 0.6, C: 0.5, E: 0.3 + (n % 5) * 0.12, A: 0.6, N: 0.4 }, values: { family: 4, ambition: 3, faith: 3, adventure: 3, social: 3 },
  slots: ['weekday:evening', 'weekend:morning', 'weekend:evening'], embedding: null, waitingDays: 0, pastMates: [], blocked: [], priority: 0, ...o,
});
const pool = (k: number, o: (i: number) => Partial<Candidate> = () => ({})) => Array.from({ length: k }, (_, i) => make(o(i)));
beforeEach(() => { n = 0; });

describe('hard filters', () => {
  it('respects blocks, past circles, language, age bands and circle type', () => {
    const a = make(), b = make();
    expect(hardCompatible(a, b)).toBe(true);
    expect(hardCompatible({ ...a, blocked: [b.id] }, b)).toBe(false);
    expect(hardCompatible(a, { ...b, blocked: [a.id] })).toBe(false);
    expect(hardCompatible({ ...a, pastMates: [b.id] }, b)).toBe(false);
    expect(hardCompatible({ ...a, languages: ['ur'] }, { ...b, languages: ['en'] })).toBe(false);
    expect(hardCompatible({ ...a, age: 20, agePrefRange: 5 }, { ...b, age: 30 })).toBe(false);
    expect(hardCompatible({ ...a, gender: 'woman', circlePref: 'women_only' }, { ...b, gender: 'man' })).toBe(false);
    expect(hardCompatible({ ...a, gender: 'woman', circlePref: 'women_only' }, { ...b, gender: 'woman' })).toBe(true);
  });
});

describe('pairScore', () => {
  it('is in [0,1] and higher for aligned people', () => {
    const a = make(), twin = make(), far = make({ interests: ['gaming', 'basketball'], goals: ['network'], values: { family: 1, ambition: 5, faith: 1, adventure: 5, social: 1 }, slots: ['weekday:morning'] });
    const s1 = pairScore(a, twin), s2 = pairScore(a, far);
    expect(s1).toBeGreaterThan(s2);
    expect(s1).toBeLessThanOrEqual(1);
    expect(s2).toBeGreaterThanOrEqual(0);
  });
});

describe('formGroups', () => {
  it('forms groups of 6 from a compatible pool and leaves nobody in two groups', () => {
    const r = formGroups(pool(18), { seed: 7 });
    expect(r.groups).toHaveLength(3);
    const ids = r.groups.flatMap((g) => g.memberIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.groups.every((g) => g.memberIds.length === 6)).toBe(true);
    expect(r.unmatched).toHaveLength(0);
  });
  it('is deterministic for a given seed', () => {
    const p = pool(20);
    expect(formGroups(p, { seed: 3 })).toEqual(formGroups(p, { seed: 3 }));
  });
  it('never groups blocked or previously-shared pairs', () => {
    const p = pool(12);
    p[0].blocked = [p[1].id];
    p[2].pastMates = [p[3].id];
    for (const g of formGroups(p, { seed: 2 }).groups) {
      expect(g.memberIds.includes(p[0].id) && g.memberIds.includes(p[1].id)).toBe(false);
      expect(g.memberIds.includes(p[2].id) && g.memberIds.includes(p[3].id)).toBe(false);
    }
  });
  it('keeps women-only members in women-only circles', () => {
    const p = pool(12, (i) => ({ gender: 'woman', circlePref: i < 6 ? 'women_only' : 'mixed' }));
    p.push(...pool(6, () => ({ gender: 'man' })));
    for (const g of formGroups(p, { seed: 1 }).groups) {
      if (g.type === 'women_only') expect(g.memberIds.every((id) => p.find((c) => c.id === id)!.gender === 'woman')).toBe(true);
    }
  });
  it('leaves too-small pools unmatched (cold start)', () => {
    const r = formGroups(pool(4));
    expect(r.groups).toHaveLength(0);
    expect(r.unmatched).toHaveLength(4);
  });
  it('requires shared availability, relaxing it for people who waited > 14 days', () => {
    const p = pool(6, (i) => ({ slots: i === 0 ? ['weekday:morning', 'weekday:afternoon'] : ['weekend:evening', 'weekend:morning'] }));
    const strict = formGroups(p).groups;
    expect(strict.flatMap((g) => g.memberIds)).not.toContain(p[0].id);
    const w = p.map((c, i) => (i === 0 ? { ...c, slots: ['weekend:evening'], waitingDays: 20 } : c));
    const relaxedRun = formGroups(w).groups;
    expect(relaxedRun).toHaveLength(1);
    expect(relaxedRun[0].memberIds).toContain(w[0].id);
  });
  it('caps very introverted members', () => {
    const p = pool(6, (i) => ({ traits: { O: 0.6, C: 0.5, E: i < 5 ? 0.1 : 0.9, A: 0.6, N: 0.4 } }));
    expect(formGroups(p).groups).toHaveLength(0);
  });
  it('seeds from the longest-waiting / highest-priority members first', () => {
    const p = pool(13);
    p[12].priority = 2;
    const g = formGroups(p, { seed: 1 }).groups;
    expect(g[0].memberIds).toContain(p[12].id);
  });
  it('group score blends mean, weakest link and balance', () => {
    const r = formGroups(pool(6));
    const g = r.groups[0];
    expect(g.score).toBeGreaterThan(0.4);
    expect(g.minPair).toBeLessThanOrEqual(g.meanPair);
  });
});

describe('backfill & explanation', () => {
  it('picks the best compatible candidate and none when nobody fits', () => {
    const members = pool(5);
    const candidates = pool(3);
    candidates[0].blocked = [members[0].id];
    const pick = pickBackfill(members, candidates);
    expect(pick?.id).not.toBe(candidates[0].id);
    expect(pickBackfill(members, [{ ...candidates[1], languages: ['fr'] }])).toBeNull();
  });
  it('whyFit uses only shared tags and goals', () => {
    const me = make({ interests: ['hiking', 'coffee', 'books'] });
    const others = [make({ interests: ['hiking', 'coffee'] }), make({ interests: ['hiking'] })];
    const w = whyFit(me, others, (s) => s.toUpperCase());
    expect(w.why).toContain('HIKING');
    expect(w.shared[0]).toBe('hiking');
    expect(w.why).not.toMatch(/\d/);
  });
  it('groupValid demands two bonds per member', () => {
    const g = pool(6);
    expect(groupValid(g, new PairCache())).toBe(true);
  });
  it('rng is deterministic', () => { const a = rng(5), b = rng(5); expect([a(), a()]).toEqual([b(), b()]); });
});
