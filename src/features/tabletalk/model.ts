import type { PersonSummary } from '@/components/PersonRow';
import { formatTime } from '@/lib/format';
import { t } from '@/i18n';

export type TableTalkCard = {
  id: string; message: string; venue_name: string; latitude: number; longitude: number; starts_at: string; ends_at: string; expires_at: string;
  capacity: number | null; joined_count: number; approval_required: boolean; status: string; category: string; host: PersonSummary; mine: boolean;
  my_status: 'interested' | 'requested' | 'joined' | 'declined' | 'removed' | null; distance_km: number | null;
};

export type TableTalkDetail = TableTalkCard & { people: (PersonSummary & { state: string })[] };

export const minutesLeft = (iso: string) => Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60_000));

export const talkLine = (x: TableTalkCard) =>
  [x.category, x.venue_name, `${formatTime(x.starts_at)} – ${formatTime(x.ends_at)}`,
    x.status === 'active' ? t('talk.left', { n: minutesLeft(x.expires_at) }) : t(`talk.status.${x.status}`)].join(' · ');
