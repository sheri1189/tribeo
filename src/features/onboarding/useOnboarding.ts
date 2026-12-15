import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { getEmbeddingProvider } from '@/lib/embedding';
import { computeTraits, type PersonalityAnswers, type ValueKey } from './questions';

export type OnboardingData = {
  firstName?: string;
  cityId?: string;
  languages?: string[];
  pronouns?: string;
  gender?: 'woman' | 'man' | 'non_binary' | 'prefer_not';
  avatarKey?: string;
  circlePref?: 'mixed' | 'women_only' | 'men_only';
  agePrefRange?: 5 | 8 | 60;
  interests?: string[];
  interestText?: string;
  personality?: PersonalityAnswers;
  values?: Partial<Record<ValueKey, number>>;
  goals?: string[];
  slots?: string[];
  budget?: 'low' | 'mid' | 'high';
  notifyTime?: string;
};

type State = {
  data: OnboardingData;
  hydrated: boolean;
  hydrate: (draft: unknown, firstName: string | null | undefined) => void;
  /** Merge a step's values and autosave the draft (best effort; never blocks the UI). */
  save: (patch: OnboardingData, nextStep: number) => Promise<void>;
  reset: () => void;
};

export const useOnboarding = create<State>((set, get) => ({
  data: {},
  hydrated: false,
  hydrate: (draft, firstName) => {
    if (get().hydrated) return;
    const d = (draft && typeof draft === 'object' ? draft : {}) as OnboardingData;
    set({ data: { ...(firstName ? { firstName } : {}), ...d }, hydrated: true });
  },
  save: async (patch, nextStep) => {
    const data = { ...get().data, ...patch };
    set({ data });
    await supabase.rpc('save_onboarding_draft', { p_step: nextStep, p_data: patch as never });
  },
  reset: () => set({ data: {}, hydrated: false }),
}));

export function buildPayload(d: OnboardingData, timezone: string) {
  const days = ['weekday', 'weekend'];
  const availability: Record<string, string[]> = {};
  for (const day of days) availability[day] = (d.slots ?? []).filter((s) => s.startsWith(day + ':')).map((s) => s.split(':')[1]);
  return {
    first_name: d.firstName?.trim(),
    city_id: d.cityId,
    languages: d.languages ?? ['en'],
    pronouns: d.pronouns || null,
    avatar_key: d.avatarKey,
    gender: d.gender,
    circle_pref: d.circlePref ?? 'mixed',
    age_pref_range: d.agePrefRange ?? 8,
    interests: d.interests ?? [],
    interest_text: d.interestText || null,
    goals: d.goals ?? [],
    personality: { answers: d.personality ?? {}, traits: computeTraits(d.personality ?? {}) },
    values: d.values ?? {},
    availability,
    budget_band: d.budget ?? 'mid',
    notify_time: d.notifyTime ?? '19:00',
    timezone,
  };
}

/** Embeds interests + free text (mock provider unless a real one is configured) and calls the RPC. */
export async function submitOnboarding(d: OnboardingData, timezone: string, interestLabels: string[]) {
  const text = [...interestLabels, d.interestText ?? ''].join(' ');
  const embedding = await getEmbeddingProvider().embed(text);
  return supabase.rpc('submit_onboarding', { p_payload: buildPayload(d, timezone) as never, p_embedding: embedding });
}
