import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { useAuth } from '@/features/auth/useAuth';
import { FriendPicker } from '@/features/social/FriendPicker';
import { act } from '@/features/social/RelationActions';
import { refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';
import type { TribeSummary } from './index';

type Member = PersonSummary & { role: string };
type Tribe = TribeSummary & {
  description: string | null; rules: string | null; requested: boolean; muted: boolean; can_invite: boolean; permissions: string[];
  conversation_id: string | null; member_list: Member[]; join_requests: (PersonSummary & { id: string })[];
};

export default function TribeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuth((s) => s.session?.user.id);
  const query = useRpc<Tribe>('get_tribe', { p_id: id });
  const [picked, setPicked] = useState<Member | null>(null);
  const [invite, setInvite] = useState<string[]>([]);
  const x = query.data;
  const can = (p: string) => !!x?.permissions.includes(p);
  const run = async (fn: string, args: Record<string, unknown>, done?: string) => {
    setPicked(null);
    const ok = await act(fn, args, done);
    await refresh('get_tribe', 'tribes_home');
    return ok;
  };
  const leave = async (fn: 'leave_tribe' | 'delete_tribe', title: string) => {
    if ((await confirm({ title, destructive: true, icon: 'leave' })) && (await run(fn, { p_id: id }))) router.back();
  };

  return (
    <Screen title={x?.name ?? t('tribes.title')} testID="screen-tribe" right={can('edit_tribe') ? <IconButton icon="edit" label={t('tribes.edit')} onPress={() => router.push({ pathname: '/(main)/tribes/form', params: { id } } as never)} /> : undefined}>
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()}>
        {x ? (
          <>
            <Text variant="bodySmall" color="textMuted">{[t('tribes.membersCount', { n: x.members }), t(`options.privacy.${x.privacy}`), x.category].filter(Boolean).join(' · ')}</Text>
            {x.description ? <Text variant="body">{x.description}</Text> : null}
            {x.rules ? <Text variant="bodySmall" color="textSecondary">{`${t('tribes.rules')}: ${x.rules}`}</Text> : null}
            {x.role ? (
              <>
                <Button title={t('tribes.chat')} leadingIcon="tabThread" onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: x.conversation_id } } as never)} />
                <Button title={x.muted ? t('chat.unmute') : t('chat.mute')} leadingIcon={x.muted ? 'bell' : 'bellOff'} variant="secondary" size="md" onPress={() => void run('mute_tribe', { p_id: id, p_muted: !x.muted })} />
              </>
            ) : x.invitation_id ? (
              <Button title={t('social.accept')} leadingIcon="check" onPress={() => void run('respond_tribe_invitation', { p_id: x.invitation_id, p_accept: true })} />
            ) : (
              <Button title={x.requested ? t('tribes.requested') : t('tribes.join')} leadingIcon="userAdd" disabled={x.requested} onPress={() => void run('join_tribe', { p_id: id })} testID="btn-join-tribe" />
            )}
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
                trailing={m.user_id !== me && (can('manage_roles') || can('remove_members')) ? <IconButton icon="more" label={t('chat.actions')} onPress={() => setPicked(m)} /> : undefined} />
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
        {can('remove_members') ? <ListItem icon="userX" destructive title={t('common.remove')} onPress={() => picked && void run('remove_tribe_member', { p_id: id, p_user: picked.user_id })} /> : null}
      </BottomSheet>
    </Screen>
  );
}
