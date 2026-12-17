import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { queryClient } from '@/lib/query/client';
import { reportError } from '@/lib/monitoring';
import { useAuth } from '@/features/auth/useAuth';
import i18n, { t } from '@/i18n';
import type { Availability, CityRow, Proficiency } from './model';

export type Photo = { id: string; path: string; thumb_path: string };

/** Shape returned by `get_my_onboarding`. */
export type MyOnboarding = {
  profile: {
    username: string | null; first_name: string | null; last_name: string | null; gender: string | null; pronouns: string | null;
    bio: string | null; occupation: string | null; education: string | null; relationship_status: string | null;
    show_relationship: boolean; hometown: string | null; onboarding_step: number; onboarding_completed_at: string | null;
  };
  date_of_birth: string | null;
  age: number | null;
  location: { country_code: string; country: string; city_id: string; city: string; area: string | null; address: string | null; latitude: number | null; longitude: number | null } | null;
  photos: Photo[];
  interest_ids: string[];
  custom_interests: string[];
  lifestyle: {
    activities: string[]; indoor_outdoor: string | null; weekend: string[]; weekend_text: string | null; meetup_types: string[];
    availability: Availability; professional: string[]; professional_text: string | null; social_energy: number | null;
    smoking: string | null; drinking: string | null;
  } | null;
  languages: { code: string; proficiency: Proficiency }[];
  preferences: {
    age_min: number; age_max: number; max_distance_km: number; show_me: string; preferred_interest_ids: string[]; who_can_request: string;
    discoverable: boolean; distance_visibility: string; profile_visibility: string; who_can_message: string; who_can_follow: string;
    show_online: boolean; show_last_seen: boolean;
  };
  verification: 'none' | 'pending' | 'approved' | 'rejected';
};

export type Interest = { id: string; category: string; name: string };
export type Country = { code: string; name: string };

export const ONBOARDING_KEY = ['onboarding'] as const;

export function useOnboarding() {
  return useQuery({
    queryKey: ONBOARDING_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_onboarding');
      if (error || !data) throw new Error(error?.message ?? 'no data');
      return data as MyOnboarding;
    },
  });
}

async function rows<T>(table: string, columns: string, order: string): Promise<T[]> {
  const { data, error } = await supabase.from(table).select(columns).order(order);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

const reference = { staleTime: 24 * 3_600_000 };
export const useCountries = () => useQuery({ queryKey: ['countries'], queryFn: () => rows<Country>('countries', 'code,name', 'name'), ...reference });
export const useCities = () => useQuery({ queryKey: ['cities'], queryFn: () => rows<CityRow>('cities', 'id,country_code,name,latitude,longitude', 'name'), ...reference });
export const useInterests = () => useQuery({ queryKey: ['interests'], queryFn: () => rows<Interest>('interests', 'id,category,name', 'name'), ...reference });
export const useInterestCategories = () => useQuery({ queryKey: ['interest_categories'], queryFn: () => rows<{ slug: string; name: string }>('interest_categories', 'slug,name', 'position'), ...reference });

export type CallResult<T = unknown> = { ok: true; data: T } | { ok: false; code: string; field?: string; message: string };

export function errorText(code: string, field?: string): string {
  if (code === 'taken' && field === 'username') return t('forms.username.taken');
  return i18n.exists(`errors.${code}`) ? t(`errors.${code}`) : t('common.genericError');
}

/** Calls a server function and turns its stable error code into the field and message to show. */
export async function call<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<CallResult<T>> {
  const { data, error } = await supabase.rpc(fn, args);
  if (!error) return { ok: true, data: data as T };
  const code = error.message;
  const field = error.details || undefined;
  if (!i18n.exists(`errors.${code}`) && code !== 'taken') reportError(error);
  return { ok: false, code, field, message: errorText(code, field) };
}

/** After a successful write: reload what the user entered and how far they have got. */
export async function refreshOnboarding(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ONBOARDING_KEY });
  await useAuth.getState().refresh();
}
