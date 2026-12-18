import { toDisplay, toKm, type Units } from '@/lib/units';
import type { Values } from '@/components/form/SchemaForm';

export const SECTIONS = ['recommended', 'nearby', 'interests', 'mutual', 'new', 'active', 'community'] as const;
export type Section = (typeof SECTIONS)[number];

export type Card = {
  user_id: string;
  first_name: string;
  username: string;
  photo: string | null;
  verified: boolean;
  age: number;
  city: string | null;
  distance_km: number | null;
  bio: string | null;
  photos: string[];
  interests: string[];
  shared_interests: string[];
  shared_activities: string[];
  mutual_friends: number;
  relation: { friend: boolean; request: 'sent' | 'received' | null; request_id: string | null; following: 'active' | 'pending' | null };
};

export type Profile = Card & {
  last_name: string | null;
  gender: string | null;
  pronouns: string | null;
  occupation: string | null;
  education: string | null;
  hometown: string | null;
  relationship_status: string | null;
  languages: string[];
  activities: string[];
  followers: number;
  friends: number;
};

/** What the filter form holds, turned into the server's filter object. Blank values are left out. */
export function toFilters(v: Values, units: Units): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const set = (key: string, value: unknown) => {
    if (value === '' || value === undefined || value === false || (Array.isArray(value) && !value.length)) return;
    out[key] = value;
  };
  set('age_min', v.age_min === '' ? '' : Number(v.age_min));
  set('age_max', v.age_max === '' ? '' : Number(v.age_max));
  set('max_distance_km', v.distance ? toKm(Number(v.distance), units) : '');
  set('gender', v.gender);
  set('country_code', v.country_code);
  set('city_id', v.city_id);
  set('interest_ids', v.interest_ids);
  set('hobby', typeof v.hobby === 'string' ? v.hobby.trim() : v.hobby);
  set('activities', v.activities);
  set('languages', v.languages);
  set('days', v.days);
  set('verified_only', v.verified_only);
  set('active_within_hours', v.active === '' ? '' : Number(v.active));
  return out;
}

export function fromFilters(f: Record<string, unknown>, units: Units): Values {
  return {
    ...f,
    age_min: f.age_min ? String(f.age_min) : '',
    age_max: f.age_max ? String(f.age_max) : '',
    distance: f.max_distance_km ? String(toDisplay(Number(f.max_distance_km), units)) : '',
    active: f.active_within_hours ? String(f.active_within_hours) : '',
  };
}
