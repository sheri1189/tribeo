import { computeTraits, PERSONALITY_ITEMS } from '../questions';
import { buildPayload } from '../useOnboarding';
import { basicsSchema, interestsSchema } from '../schemas';
import { mockEmbed, EMBEDDING_DIM } from '@/lib/embedding';

describe('computeTraits', () => {
  it('is neutral with no answers', () => expect(Object.values(computeTraits({})).every((v) => v === 0.5)).toBe(true));
  it('flips reverse-keyed items', () => {
    const all5 = Object.fromEntries(PERSONALITY_ITEMS.map((i) => [i.id, 5]));
    expect(computeTraits(all5).O).toBe(0.5); // 5 on a normal item + 5 on a reverse item cancel out
    expect(computeTraits({ p1: 5, p2: 1 }).O).toBe(1);
    expect(computeTraits({ p1: 1, p2: 5 }).O).toBe(0);
  });
});

describe('buildPayload', () => {
  it('groups availability and computes traits', () => {
    const p = buildPayload({ firstName: ' Emily ', cityId: 'c', slots: ['weekday:evening', 'weekend:morning', 'weekend:evening'], personality: { p1: 5, p2: 1 } }, 'America/New_York');
    expect(p.first_name).toBe('Emily');
    expect(p.availability).toEqual({ weekday: ['evening'], weekend: ['morning', 'evening'] });
    expect(p.personality.traits.O).toBe(1);
    expect(p.circle_pref).toBe('mixed');
  });
});

describe('schemas', () => {
  it('requires 5–12 interests', () => {
    expect(interestsSchema.safeParse({ interests: ['a', 'b', 'c', 'd'] }).success).toBe(false);
    expect(interestsSchema.safeParse({ interests: ['a', 'b', 'c', 'd', 'e'], interestText: '' }).success).toBe(true);
    expect(interestsSchema.safeParse({ interests: Array.from({ length: 13 }, (_, i) => `i${i}`) }).success).toBe(false);
  });
  it('validates basics', () => {
    const ok = { firstName: 'Emily', cityId: 'x', languages: ['en'], gender: 'woman', avatarKey: 'a1', pronouns: '' };
    expect(basicsSchema.safeParse(ok).success).toBe(true);
    expect(basicsSchema.safeParse({ ...ok, firstName: 'A' }).success).toBe(false);
    expect(basicsSchema.safeParse({ ...ok, firstName: 'Ay3sha' }).success).toBe(false);
  });
});

describe('mockEmbed', () => {
  it('is deterministic, normalised and similarity-preserving', () => {
    const a = mockEmbed('hiking coffee books');
    const b = mockEmbed('hiking coffee books');
    const c = mockEmbed('hiking coffee photography');
    const d = mockEmbed('gaming baseball football');
    const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i], 0);
    expect(a).toHaveLength(EMBEDDING_DIM);
    expect(a).toEqual(b);
    expect(dot(a, a)).toBeCloseTo(1, 1);
    expect(dot(a, c)).toBeGreaterThan(dot(a, d));
  });
});
