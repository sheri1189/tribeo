import type { PersonSummary } from '@/components/PersonRow';
import type { IconName } from '@/components/ui/Icon';
import type { BadgeProps } from '@/components/ui/Badge';
import { formatTime } from '@/lib/format';
import { formatDistance, type Units } from '@/lib/units';
import { t } from '@/i18n';

export type TableTalkStatus = 'active' | 'ended' | 'expired' | 'cancelled';
export type ParticipantState = 'interested' | 'requested' | 'joined' | 'declined' | 'removed';

export type TableTalkCardData = {
  id: string;
  message: string;
  venue_name: string;
  latitude: number;
  longitude: number;
  starts_at: string;
  ends_at: string;
  expires_at: string;
  ended_at: string | null;
  capacity: number | null;
  joined_count: number;
  approval_required: boolean;
  status: TableTalkStatus;
  category: string;
  category_slug?: string;
  host: PersonSummary;
  mine: boolean;
  my_status: ParticipantState | null;
  can_contact: boolean;
  distance_km: number | null;
};

export type TableTalkCard = TableTalkCardData;

export type TableTalkDetail = TableTalkCardData & {
  people: (PersonSummary & { state: ParticipantState })[];
};

export type TableTalkDashboardStats = {
  total: number;
  active: number;
  completed: number;
  expired: number;
  cancelled: number;
  reached: number;
  views: number;
  interested: number;
  joined: number;
  engagement_rate: number;
};

const CATEGORY_ICONS: Record<string, IconName> = {
  coffee: 'cafe',
  lunch: 'food',
  dinner: 'food',
  study: 'lightbulb',
  networking: 'users',
  casual_meetup: 'sparkles',
};

export const categoryIcon = (slug?: string): IconName => (slug && CATEGORY_ICONS[slug]) || 'food';

export const statusTone = (status: string): BadgeProps['tone'] => {
  switch (status) {
    case 'active':
      return 'success';
    case 'expired':
      return 'warning';
    case 'cancelled':
      return 'danger';
    default:
      return 'muted';
  }
};

export const stateTone = (state: string): BadgeProps['tone'] => {
  switch (state) {
    case 'joined':
      return 'success';
    case 'requested':
      return 'primary';
    case 'interested':
      return 'accent';
    case 'removed':
    case 'declined':
      return 'danger';
    default:
      return 'muted';
  }
};

export const minutesLeft = (iso: string, nowMs = Date.now()) =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - nowMs) / 60_000));

export const talkRemaining = (x: Pick<TableTalkCardData, 'status' | 'expires_at' | 'ends_at'>, nowMs = Date.now()): string => {
  if (x.status !== 'active') return t(`talk.status.${x.status}`);
  const endMs = Math.min(new Date(x.expires_at).getTime(), new Date(x.ends_at).getTime());
  const mins = Math.max(0, Math.ceil((endMs - nowMs) / 60_000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? t('talk.hoursMinsLeft', { h, m }) : t('talk.hoursLeft', { h });
  }
  return t('talk.left', { n: mins });
};

export const talkLine = (x: TableTalkCardData, units?: Units, nowMs = Date.now()) =>
  [
    x.category,
    x.venue_name,
    `${formatTime(x.starts_at)} – ${formatTime(x.ends_at)}`,
    x.distance_km != null && units ? formatDistance(x.distance_km, units) : null,
    talkRemaining(x, nowMs),
  ]
    .filter(Boolean)
    .join(' · ');
