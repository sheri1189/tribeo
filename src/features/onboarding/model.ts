/** Onboarding rules and option lists. No React, so everything here is unit-tested. */
import { z } from 'zod';
import { t } from '@/i18n';
import { ageFromDob } from '@/components/ui/DatePickerField';
import { MIN_AGE, MIN_INTERESTS, MIN_PHOTOS, PHOTO_MAX_BYTES } from '@/lib/constants';

export const GENDERS = ['man', 'woman', 'non_binary', 'undisclosed'] as const;
export const RELATIONSHIPS = ['single', 'in_relationship', 'married', 'undisclosed'] as const;
export const INDOOR = ['indoor', 'outdoor', 'both'] as const;
export const HABITS = ['no', 'sometimes', 'yes', 'undisclosed'] as const;
export const ACTIVITIES = ['hiking', 'board_games', 'brunch', 'cooking', 'baseball', 'basketball', 'football', 'pickleball', 'bowling', 'cricket', 'study', 'road_trips', 'gym', 'cycling', 'movies', 'photo_walks', 'volunteering'] as const;
export const WEEKEND = ['sports', 'family', 'friends', 'relaxing', 'exploring', 'learning'] as const;
export const MEETUPS = ['coffee', 'lunch', 'dinner', 'study', 'sports', 'networking', 'casual'] as const;
export const WORK = ['startups', 'ai', 'design', 'marketing', 'finance', 'education', 'health', 'engineering'] as const;
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const SLOTS = ['morning', 'afternoon', 'evening', 'night'] as const;
export const LANGUAGE_CODES = ['en', 'ur', 'pa', 'sd', 'ps', 'ar', 'hi', 'bn', 'fa', 'tr', 'fr', 'es', 'de', 'zh'] as const;
export const PROFICIENCY = ['native', 'fluent', 'conversational'] as const;

export type Proficiency = (typeof PROFICIENCY)[number];
export type Availability = Partial<Record<string, string[]>>;

/** `options.<group>.<value>` lists for selects and chips. */
export const optionsFor = (group: string, values: readonly string[]) => values.map((value) => ({ value, label: t(`options.${group}.${value}`) }));

export function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function toggleSlot(a: Availability, day: string, slot: string): Availability {
  const slots = toggle(a[day] ?? [], slot);
  const next = { ...a };
  if (slots.length) next[day] = slots;
  else delete next[day];
  return next;
}

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;

/** Why a picked file can't be used, or null when it is fine. */
export function photoProblem(a: { uri: string; mimeType?: string | null; fileSize?: number | null }): 'badType' | 'tooLarge' | null {
  const okType = a.mimeType ? PHOTO_TYPES.includes(a.mimeType.toLowerCase()) : PHOTO_EXT.test(a.uri);
  if (!okType) return 'badType';
  return (a.fileSize ?? 0) > PHOTO_MAX_BYTES ? 'tooLarge' : null;
}

/** Steps whose required data is still missing; mirrors the checks in `complete_onboarding`. */
export function missingSteps(d: {
  profile: { first_name: string | null; last_name: string | null; username: string | null; gender: string | null };
  date_of_birth: string | null;
  photos: unknown[];
  location: unknown;
  interest_ids: unknown[];
  custom_interests: unknown[];
  languages: unknown[];
}): ('basics' | 'photos' | 'location' | 'interests' | 'lifestyle')[] {
  const p = d.profile;
  return [
    ...(p.first_name && p.last_name && p.username && p.gender && d.date_of_birth ? [] : ['basics' as const]),
    ...(d.photos.length >= MIN_PHOTOS ? [] : ['photos' as const]),
    ...(d.location ? [] : ['location' as const]),
    ...(d.interest_ids.length + d.custom_interests.length >= MIN_INTERESTS ? [] : ['interests' as const]),
    ...(d.languages.length ? [] : ['lifestyle' as const]),
  ];
}

export type CityRow = { id: string; country_code: string; name: string; latitude: number; longitude: number };

/** Closest seeded city, by flat-earth distance: good enough to preselect a field the user can change. */
export function nearestCity(cities: CityRow[], latitude: number, longitude: number): CityRow | null {
  const k = Math.cos((latitude * Math.PI) / 180);
  let best: CityRow | null = null;
  let bestD = Infinity;
  for (const c of cities) {
    const d = (c.latitude - latitude) ** 2 + ((c.longitude - longitude) * k) ** 2;
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

export const USERNAME_RE = /^[a-z0-9._]{3,20}$/;
// Same characters the database rejects, so non-Latin names are allowed.
const NAME_RE = /^[^0-9_!@#$%^&*()+=[\]{};:"\\|,<>/?~`]+$/;

const name = (min: number) =>
  z.string().trim().min(1, t('forms.required')).min(min, t('forms.tooShort', { n: min })).max(30, t('forms.tooLong', { n: 30 })).regex(NAME_RE, t('forms.nameInvalid'));
const optional = (max: number) => z.string().max(max, t('forms.tooLong', { n: max }));

export const basicsSchema = z.object({
  first_name: name(2),
  last_name: name(1),
  username: z.string().trim().min(1, t('forms.required')).regex(USERNAME_RE, t('forms.username.invalid')),
  date_of_birth: z.string().min(1, t('forms.required')).refine((v) => (ageFromDob(v) ?? 0) >= MIN_AGE, t('forms.dob.underage')),
  gender: z.string().min(1, t('forms.required')),
  pronouns: optional(20),
  bio: optional(280),
  occupation: optional(60),
  education: optional(80),
  relationship_status: z.string(),
  show_relationship: z.boolean(),
  hometown: optional(60),
});
export type BasicsValues = z.infer<typeof basicsSchema>;
