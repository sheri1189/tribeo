import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { Avatar } from '@/components/ui/Avatar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { useAuth } from '@/features/auth/useAuth';
import { useSignedUrl } from '@/features/onboarding/photos';
import { FriendPicker } from '@/features/social/FriendPicker';
import { act } from '@/features/social/RelationActions';
import { formatDateTime } from '@/lib/format';
import { refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';
import type { TribeSummary } from './index';

type Member = PersonSummary & { role: string };
type SharedEvent = { id: string; title: string; starts_at: string; venue_name: string; status: string };
type SharedTalk = { id: string; venue_name: string; starts_at: string; expires_at: string; category: string | null; status: string };
type Shareable = { events: { id: string; title: string; starts_at: string; venue_name: string }[]; table_talks: { id: string; venue_name: string; starts_at: string; category: string | null }[] };
type Tribe = TribeSummary & {
  description: string | null; rules: string | null; who_can_post: string; who_can_invite: string;
  requested: boolean; muted: boolean; can_invite: boolean; permissions: string[];
  conversation_id: string | null; member_list: Member[]; join_requests: (PersonSummary & { id: string })[];
  shared_events?: SharedEvent[]; shared_table_talks?: SharedTalk[];
};

const RANK: Record<string, number> = { owner: 4, admin: 3, moderator: 2, member: 1 };
const POST_RANK: Record<string, number> = { members: 1, moderators: 2, admins: 3 };

export default function TribeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuth((s) => s.session?.user.id);
  const query = useRpc<Tribe>('get_tribe', { p_id: id });
  const [shareOpen, setShareOpen] = useState(false);
  const shareable = useRpc<Shareable>('my_shareable_to_tribe', { p_tribe_id: id }, { enabled: shareOpen });
  useLive('tribes', ['get_tribe', 'tribes_home'], `id=eq.${id}`);
  useLive('tribe_members', ['get_tribe', 'tribes_home'], `tribe_id=eq.${id}`);
  useLive('tribe_invitations', ['get_tribe', 'tribes_home'], `tribe_id=eq.${id}`);
  useLive('event_shares', ['get_tribe'], `tribe_id=eq.${id}`);
  useLive('table_talk_audiences', ['get_tribe']);
  const [picked, setPicked] = useState<Member | null>(null);
  const [invite, setInvite] = useState<string[]>([]);
  const x = query.data;
  const pictureUri = useSignedUrl('media', x?.picture ?? undefined);
  const can = (p: string) => !!x?.permissions.includes(p);
  const canShare = Boolean(x?.role && (RANK[x.role] ?? 0) >= (POST_RANK[x.who_can_post] ?? 1));
  const run = async (fn: string, args: Record<string, unknown>, done?: string) => {
    setPicked(null);
    const ok = await act(fn, args, done);
    await refresh('get_tribe', 'tribes_home');
    return ok;
  };
  const leave = async (fn: 'leave_tribe' | 'delete_tribe', title: string) => {
    if ((await confirm({ title, destructive: true, icon: 'leave' })) && (await run(fn, { p_id: id }))) router.back();
  };
  const shareItem = async (kind: 'event' | 'table_talk', refId: string) => {
    setShareOpen(false);
    const ok = await run('share_to_tribe', { p_tribe_id: id, p_kind: kind, p_ref_id: refId }, t('tribes.sharedDone'));
    if (ok) await refresh('list_messages', 'my_conversations');
  };

  return (
    <Screen title={x?.name ?? t('tribes.title')} testID="screen-tribe" right={can('edit_tribe') ? <IconButton icon="edit" label={t('tribes.edit')} onPress={() => router.push({ pathname: '/(main)/tribes/form', params: { id } } as never)} /> : undefined}>
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()} skeleton={<SkeletonList />}
        empty={!query.isPending && !x} emptyProps={{ icon: 'users', title: t('common.notFound') }}>
        {x ? (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar uri={pictureUri} name={x.name} size={76} />
              <Text variant="h3">{x.name}</Text>
              <Text variant="bodySmall" color="textMuted">{[t('tribes.membersCount', { n: x.members }), t(`options.privacy.${x.privacy}`), x.category].filter(Boolean).join(' · ')}</Text>
            </View>
            {x.description ? <Text variant="body">{x.description}</Text> : null}
            {x.rules ? <Text variant="bodySmall" color="textSecondary">{`${t('tribes.rules')}: ${x.rules}`}</Text> : null}
            {x.role ? (
              <>
                <Button title={t('tribes.chat')} leadingIcon="chat" onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: x.conversation_id } } as never)} />
                <Button title={x.muted ? t('chat.unmute') : t('chat.mute')} leadingIcon={x.muted ? 'bell' : 'bellOff'} variant="secondary" size="md" onPress={() => void run('mute_tribe', { p_id: id, p_muted: !x.muted })} />
                {canShare ? <Button title={t('tribes.shareToTribe')} leadingIcon="share" variant="secondary" size="md" onPress={() => setShareOpen(true)} testID="btn-share-tribe" /> : null}
              </>
            ) : x.invitation_id ? (
              <Button title={t('social.accept')} leadingIcon="check" onPress={() => void run('respond_tribe_invitation', { p_id: x.invitation_id, p_accept: true })} />
            ) : (
              <Button title={x.requested ? t('tribes.requested') : t('tribes.join')} leadingIcon="userAdd" disabled={x.requested} onPress={() => void run('join_tribe', { p_id: id })} testID="btn-join-tribe" />
            )}
            {x.shared_events?.length ? (
              <>
                <Text variant="h3">{t('tabs.events')}</Text>
                {x.shared_events.map((ev) => (
                  <ListItem key={ev.id} icon="calendar" title={ev.title} subtitle={`${formatDateTime(ev.starts_at)} · ${ev.venue_name}`} chevron
                    onPress={() => router.push({ pathname: '/(main)/events/[id]', params: { id: ev.id } } as never)} />
                ))}
              </>
            ) : null}
            {x.shared_table_talks?.length ? (
              <>
                <Text variant="h3">{t('tabs.tableTalk')}</Text>
                {x.shared_table_talks.map((tt) => (
                  <ListItem key={tt.id} icon="cafe" title={tt.venue_name} subtitle={[tt.category, formatDateTime(tt.starts_at)].filter(Boolean).join(' · ')} chevron
                    onPress={() => router.push({ pathname: '/(main)/table-talk/[id]', params: { id: tt.id } } as never)} />
                ))}
              </>
            ) : null}
            {x.join_requests.map((r) => (
              <PersonRow key={r.id} person={r} subtitle={t('tribes.wantsToJoin')} trailing={
                <>
                  <IconButton icon="check" label={t('social.accept')} onPress={() => void run('respond_tribe_invitation', { p_id: r.id, p_accept: true })} />
                  <IconButton icon="close" label={t('social.decline')} onPress={() => void run('respond_tribe_invitation', { p_id: r.id, p_accept: false })} />
                </>
              } />
            ))}
            {x.can_invite ? (
              <>
                <FriendPicker label={t('tribes.addFriends')} value={invite} onChange={setInvite} exclude={x.member_list.map((m) => m.user_id)} />
                {invite.length ? <Button title={t('tribes.invite')} leadingIcon="send" size="md" onPress={() => void run('invite_to_tribe', { p_id: id, p_user_ids: invite }, t('invite.sendDone')).then(() => setInvite([]))} /> : null}
              </>
            ) : null}
            {x.member_list.map((m) => (
              <PersonRow key={m.user_id} person={m} subtitle={t(`options.memberRole.${m.role}`)}
                trailing={m.user_id !== me && (can('manage_roles') || (can('remove_members') && (RANK[m.role] ?? 0) < (RANK[x.role ?? ''] ?? 0))) ? <IconButton icon="more" label={t('chat.actions')} onPress={() => setPicked(m)} /> : undefined} />
            ))}
            {x.role && x.role !== 'owner' ? <Button title={t('tribes.leave')} leadingIcon="leave" variant="ghost" size="md" onPress={() => void leave('leave_tribe', t('tribes.leave'))} /> : null}
            {can('delete_tribe') ? <Button title={t('tribes.delete')} leadingIcon="trash" variant="danger" size="md" onPress={() => void leave('delete_tribe', t('tribes.delete'))} /> : null}
            <Button title={t('report.title')} leadingIcon="report" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'tribe', id } } as never)} />
          </>
        ) : null}
      </StateView>
      <BottomSheet visible={!!picked} onClose={() => setPicked(null)} title={picked?.first_name ?? ''}>
        {can('manage_roles') ? ['admin', 'moderator', 'member', 'owner'].map((role) => (
          <ListItem key={role} icon="crown" title={t(`options.memberRole.${role}`)} onPress={() => picked && void run('set_tribe_role', { p_id: id, p_user: picked.user_id, p_role: role })} />
        )) : null}
        {can('remove_members') && picked && (RANK[picked.role] ?? 0) < (RANK[x?.role ?? ''] ?? 0) ? (
          <ListItem icon="userX" destructive title={t('common.remove')} onPress={() => picked && void run('remove_tribe_member', { p_id: id, p_user: picked.user_id })} />
        ) : null}
      </BottomSheet>
      <BottomSheet visible={shareOpen} onClose={() => setShareOpen(false)} title={t('tribes.shareToTribe')}>
        <StateView loading={shareable.isPending} error={shareable.error} onRetry={() => void shareable.refetch()} skeleton={<SkeletonList count={2} />}
          empty={!shareable.isPending && !shareable.data?.events.length && !shareable.data?.table_talks.length}
          emptyProps={{ icon: 'share', title: t('tribes.nothingToShare') }}>
          {shareable.data?.events.map((ev) => (
            <ListItem key={ev.id} icon="calendar" title={ev.title} subtitle={`${formatDateTime(ev.starts_at)} · ${ev.venue_name}`} onPress={() => void shareItem('event', ev.id)} />
          ))}
          {shareable.data?.table_talks.map((tt) => (
            <ListItem key={tt.id} icon="cafe" title={tt.venue_name} subtitle={[tt.category, formatDateTime(tt.starts_at)].filter(Boolean).join(' · ')} onPress={() => void shareItem('table_talk', tt.id)} />
          ))}
        </StateView>
      </BottomSheet>
    </Screen>
  );
}
