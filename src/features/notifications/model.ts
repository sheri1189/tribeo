import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { PersonSummary } from '@/components/PersonRow';
import type { IconName } from '@/components/ui/Icon';
import { t } from '@/i18n';

export type NotificationCategory =
  | 'friend_requests'
  | 'followers'
  | 'messages'
  | 'group_messages'
  | 'tribes'
  | 'events'
  | 'referrals'
  | 'table_talk'
  | 'system';

export const NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  'friend_requests',
  'followers',
  'messages',
  'group_messages',
  'tribes',
  'events',
  'referrals',
  'table_talk',
  'system',
];

export const NOTIFICATION_SOUNDS = ['default', 'chime', 'pop', 'bell', 'gentle'] as const;

export type NotificationItem = {
  id: string;
  category: NotificationCategory;
  type: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  actor: PersonSummary | null;
  target_title: string | null;
};

export type NotificationPref = {
  category: NotificationCategory;
  push: boolean;
  in_app: boolean;
  email: boolean;
};

export type NotificationSettings = {
  sound_enabled: boolean;
  sound: string;
  quiet_from: string | null;
  quiet_to: string | null;
  timezone: string;
};

export type NotificationSettingsData = {
  preferences: NotificationPref[];
  settings: NotificationSettings;
  muted_conversations: { id: string; kind: string; title: string | null; muted_until: string }[];
  muted_tribes: { id: string; name: string }[];
};

export function notificationIcon(type: string, category: string): IconName {
  if (type === 'call_incoming' || type === 'call_missed') return 'phone';
  switch (category) {
    case 'friend_requests':
      return 'userAdd';
    case 'followers':
      return 'userCheck';
    case 'messages':
    case 'group_messages':
      return 'chat';
    case 'tribes':
      return 'users';
    case 'events':
    case 'referrals':
      return 'calendar';
    case 'table_talk':
      return 'cafe';
    default:
      return 'bell';
  }
}

export function notificationRoute(type: string, data: Record<string, unknown>): { pathname: string; params?: Record<string, string> } | null {
  const str = (key: string) => (typeof data[key] === 'string' && data[key] ? (data[key] as string) : undefined);

  if (type === 'call_incoming') {
    const callId = str('call_id');
    const conversationId = str('conversation_id');
    const kind = str('kind') ?? 'voice';
    if (callId && conversationId) return { pathname: '/(main)/call', params: { call: callId, conversation: conversationId, kind, incoming: '1' } };
    if (conversationId) return { pathname: '/(main)/chat/[id]', params: { id: conversationId } };
  }
  if (type === 'call_missed') {
    const conversationId = str('conversation_id');
    return conversationId ? { pathname: '/(main)/chat/[id]', params: { id: conversationId } } : { pathname: '/(main)/calls' };
  }

  if (type === 'tribe_activity') {
    const refId = str('ref_id');
    const refKind = str('kind');
    if (refId && refKind === 'event') return { pathname: '/(main)/events/[id]', params: { id: refId } };
    if (refId && refKind === 'table_talk') return { pathname: '/(main)/table-talk/[id]', params: { id: refId } };
  }
  if (type === 'system_announcement') return { pathname: '/(main)/notifications' };

  const conversationId = str('conversation_id');
  if (conversationId) return { pathname: '/(main)/chat/[id]', params: { id: conversationId } };

  const tableTalkId = str('table_talk_id');
  if (tableTalkId) return { pathname: '/(main)/table-talk/[id]', params: { id: tableTalkId } };

  const eventId = str('event_id');
  if (eventId) return { pathname: '/(main)/events/[id]', params: { id: eventId } };

  const tribeId = str('tribe_id');
  if (tribeId) return { pathname: '/(main)/tribes/[id]', params: { id: tribeId } };

  const actorId = str('actor_id');
  if (type === 'friend_request') return { pathname: '/(main)/(tabs)/friends' };
  if (actorId && ['friend_accepted', 'new_follower', 'follow_request', 'follow_accepted', 'invitation_registered', 'invitation_accepted'].includes(type)) {
    return { pathname: '/(main)/profile/[id]', params: { id: actorId } };
  }
  return null;
}

export function notificationCopy(item: Pick<NotificationItem, 'type' | 'data' | 'actor' | 'target_title'>): { title: string; body: string } {
  const name = item.actor?.first_name ?? item.actor?.username ?? t('notifications.someone');
  const target = item.target_title ?? '';
  if (item.type === 'system_announcement') {
    return {
      title: typeof item.data.title === 'string' && item.data.title ? item.data.title : t('notifications.types.system_announcement.title'),
      body: typeof item.data.body === 'string' ? item.data.body : '',
    };
  }
  if (item.type === 'message' || item.type === 'mention') {
    const preview = typeof item.data.preview === 'string' && item.data.preview ? item.data.preview : '';
    return {
      title: t(`notifications.types.${item.type}.title`, { name, target }),
      body: preview || t(`notifications.types.${item.type}.body`, { name, target }),
    };
  }
  const key = `notifications.types.${item.type}`;
  const title = t(`${key}.title`, { name, target });
  const body = t(`${key}.body`, { name, target });
  if (title === `${key}.title`) {
    return { title: t('notifications.genericTitle'), body: target };
  }
  return { title, body };
}

export function notificationDayGroup(createdAt: string): 'today' | 'yesterday' | 'earlier' {
  const diff = differenceInCalendarDays(new Date(), parseISO(createdAt));
  if (diff <= 0) return 'today';
  if (diff === 1) return 'yesterday';
  return 'earlier';
}
