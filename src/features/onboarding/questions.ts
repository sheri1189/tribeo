/** Short-form Big-Five (2 items per trait, one reverse-keyed) + 5 values sliders. Answers are 1–5. */
export type Trait = 'O' | 'C' | 'E' | 'A' | 'N';
export type PersonalityItem = { id: string; trait: Trait; reverse?: boolean; textKey: string };

export const PERSONALITY_ITEMS: PersonalityItem[] = [
  { id: 'p1', trait: 'O', textKey: 'onbq.p1' }, { id: 'p2', trait: 'O', reverse: true, textKey: 'onbq.p2' },
  { id: 'p3', trait: 'C', textKey: 'onbq.p3' }, { id: 'p4', trait: 'C', reverse: true, textKey: 'onbq.p4' },
  { id: 'p5', trait: 'E', textKey: 'onbq.p5' }, { id: 'p6', trait: 'E', reverse: true, textKey: 'onbq.p6' },
  { id: 'p7', trait: 'A', textKey: 'onbq.p7' }, { id: 'p8', trait: 'A', reverse: true, textKey: 'onbq.p8' },
  { id: 'p9', trait: 'N', textKey: 'onbq.p9' }, { id: 'p10', trait: 'N', reverse: true, textKey: 'onbq.p10' },
];

export const VALUE_KEYS = ['family', 'ambition', 'faith', 'adventure', 'social'] as const;
export type ValueKey = (typeof VALUE_KEYS)[number];

export type PersonalityAnswers = Record<string, number>;

/** Trait score 0–1 per trait (reverse items flipped). Missing answers count as neutral (3). */
export function computeTraits(answers: PersonalityAnswers): Record<Trait, number> {
  const sums: Record<Trait, number[]> = { O: [], C: [], E: [], A: [], N: [] };
  for (const it of PERSONALITY_ITEMS) {
    const raw = Math.min(5, Math.max(1, answers[it.id] ?? 3));
    sums[it.trait].push(it.reverse ? 6 - raw : raw);
  }
  const out = {} as Record<Trait, number>;
  (Object.keys(sums) as Trait[]).forEach((k) => {
    const avg = sums[k].reduce((a, b) => a + b, 0) / sums[k].length;
    out[k] = Math.round(((avg - 1) / 4) * 100) / 100;
  });
  return out;
}

export const GOALS = ['friends', 'accountability', 'hobby', 'city', 'network'] as const;
export const LANGUAGES = [
  { value: 'en', label: 'English' }, { value: 'es', label: 'Español' }, { value: 'fr', label: 'Français' }, { value: 'de', label: 'Deutsch' },
  { value: 'ar', label: 'العربية' }, { value: 'pt', label: 'Português' }, { value: 'zh', label: '中文' }, { value: 'hi', label: 'हिन्दी' },
];
export const DAYPARTS = ['morning', 'afternoon', 'evening'] as const;
export const NOTIFY_TIMES = ['09:00', '12:00', '17:00', '19:00', '21:00'];
