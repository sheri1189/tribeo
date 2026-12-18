import { format, parse } from 'date-fns';
import type { PersonSummary } from '@/components/PersonRow';
import { formatDateTime, formatMoney } from '@/lib/format';
import { t } from '@/i18n';

export type EventCard = {
  id: string;
  title: string;
  cover: string | null;
  starts_at: string;
  ends_at: string;
  venue_name: string;
  status: string;
  visibility: string;
  total_seats: number;
  confirmed_count: number;
  cost_amount: number | null;
  cost_currency?: string | null;
  category: string;
  host: PersonSummary;
  mine: boolean;
  my_status: 'confirmed' | 'cancelled' | 'waitlisted' | null;
  distance_km: number | null;
};

export type EventDetail = EventCard & {
  description: string;
  address: string | null;
  latitude: number;
  longitude: number;
  registration_closes_at: string;
  instructions: string | null;
  waitlist_enabled: boolean;
  allow_referrals: boolean;
  cancel_reason: string | null;
  category_id: string;
  available_seats?: number;
  waitlist_count?: number;
  tribe_ids: string[];
  community_ids?: string[];
  shared_tribes?: { id: string; name: string }[];
  shared_communities?: { id: string; name: string }[];
  invitation_id: string | null;
  waitlist_position: number | null;
  attendees: PersonSummary[];
  pending_invitations?: { id: string; source: string; created_at: string; user: PersonSummary }[];
  waitlist?: (PersonSummary & { joined_at: string })[];
  cancellations?: { id: string; reason: string; note: string | null; created_at: string; user: PersonSummary }[];
  referrals: { id: string; message: string; referrer: PersonSummary; friend: PersonSummary }[];
  my_referrals?: { id: string; status: string; message: string; friend: PersonSummary; response_note: string | null }[];
};

export const eventLine = (e: EventCard) =>
  [
    formatDateTime(e.starts_at),
    e.venue_name,
    t('events.seats', { n: e.confirmed_count, total: e.total_seats }),
    e.cost_amount ? formatMoney(e.cost_amount, e.cost_currency ?? 'USD') : t('events.free'),
  ].join(' · ');

export const toIso = (date: unknown, time: unknown): string => {
  if (!date || !time) return '';
  return parse(`${String(date)} ${String(time)}`, 'yyyy-MM-dd HH:mm', new Date()).toISOString();
};

export const splitIso = (iso: string) => ({ date: format(new Date(iso), 'yyyy-MM-dd'), time: format(new Date(iso), 'HH:mm') });
