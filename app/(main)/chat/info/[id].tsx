import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SchemaForm } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonAvatar, PersonRow } from '@/components/PersonRow';
import { Avatar } from '@/components/ui/Avatar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/useAuth';
import type { ConversationDetail } from '@/features/chat/types';
import { useSignedUrl } from '@/features/onboarding/photos';
import { FriendPicker } from '@/features/social/FriendPicker';
import { call, refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

export default function ChatInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuth((s) => s.session?.user.id);
  const info = useRpc<ConversationDetail>('get_conversation', { p_id: id });
  useLive('conversation_members', ['get_conversation', 'my_conversations'], `conversation_id=eq.${id}`);
  useLive('conversations', ['get_conversation', 'my_conversations'], `id=eq.${id}`);
  const [add, setAdd] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const c = info.data;
  const pictureUri = useSignedUrl('media', c?.picture ?? undefined);
  const admin = c?.kind === 'group' && (c.can_edit_group ?? c.my_role === 'admin');
  const run = async (fn: string, args: Record<string, unknown>) => {
    const r = await call(fn, args);
    if (!r.ok) toast.error(r.message);
    await refresh('get_conversation', 'my_conversations');
    return r.ok;
  };

  return (
    <Screen title={c?.title ?? t('chat.info')} testID="screen-chat-info"
      right={admin ? <IconButton icon="edit" label={t('chat.editGroup')} onPress={() => setEditing(true)} testID="btn-edit-group" /> : undefined}>
      <StateView loading={info.isPending} error={info.error} onRetry={() => void info.refetch()} skeleton={<SkeletonList />}
        empty={!info.isPending && !c} emptyProps={{ icon: 'chat', title: t('common.notFound') }}>
        {c ? (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              {c.other ? <PersonAvatar person={c.other} size={72} /> : <Avatar uri={pictureUri} name={c.title} size={72} />}
              <Text variant="h3">{c.title ?? ''}</Text>
              <Text variant="caption" color="textMuted">{t('chat.members', { n: c.members.length })}</Text>
            </View>
            {c.description ? <Text variant="body" color="textSecondary">{c.description}</Text> : null}
            <Button title={c.muted ? t('chat.unmute') : t('chat.mute')} leadingIcon={c.muted ? 'bell' : 'bellOff'} variant="secondary" size="md" onPress={() => void run('mute_conversation', { p_id: id, p_hours: c.muted ? 0 : null })} />
            {c.tribe_id ? <Button title={t('tribes.open')} leadingIcon="users" variant="secondary" size="md" onPress={() => router.push({ pathname: '/(main)/tribes/[id]', params: { id: c.tribe_id } } as never)} /> : null}
            {c.members.map((m) => (
              <PersonRow key={m.user_id} person={m} subtitle={m.role === 'admin' ? t('chat.admin') : undefined}
                trailing={admin && m.user_id !== me ? (
                  <>
                    <IconButton icon="crown" label={t('chat.toggleAdmin')} onPress={() => void run('set_group_member', { p_id: id, p_user: m.user_id, p_action: m.role === 'admin' ? 'member' : 'admin' })} />
                    <IconButton icon="userX" label={t('common.remove')} onPress={() => void run('set_group_member', { p_id: id, p_user: m.user_id, p_action: 'remove' })} />
                  </>
                ) : undefined} />
            ))}
            {admin ? (
              <>
                <FriendPicker label={t('chat.addMembers')} value={add} onChange={setAdd} exclude={c.members.map((m) => m.user_id)} />
                {add.length ? <Button title={t('common.add')} leadingIcon="userAdd" size="md" onPress={() => void run('add_group_members', { p_id: id, p_user_ids: add }).then((ok) => ok && setAdd([]))} /> : null}
              </>
            ) : null}
            {c.kind === 'direct' && c.other ? (
              <View style={{ gap: 10 }}>
                <Button title={t('report.title')} leadingIcon="report" variant="secondary" size="md"
                  onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'user', id: c.other?.user_id, user: c.other?.user_id } } as never)} />
                <Button title={t('social.block')} leadingIcon="block" variant="danger" size="md" onPress={async () => {
                  const target = c.other;
                  if (!target) return;
                  if (await confirm({ title: t('social.blockTitle', { name: target.first_name ?? '' }), message: t('social.blockBody'), destructive: true, icon: 'block' })) {
                    const r = await call('block_user', { p_user: target.user_id });
                    if (!r.ok) return toast.error(r.message);
                    toast.success(t('social.blocked'));
                    await refresh('my_conversations', 'my_friends', 'blocked_list');
                    router.replace('/(main)/(tabs)/messages' as never);
                  }
                }} />
              </View>
            ) : null}
            {c.kind === 'group' ? (
              <Button title={t('chat.leave')} leadingIcon="leave" variant="danger" size="md" onPress={async () => {
                if ((await confirm({ title: t('chat.leave'), destructive: true, icon: 'leave' })) && (await run('leave_group', { p_id: id }))) router.replace('/(main)' as never);
              }} />
            ) : null}
          </>
        ) : null}
      </StateView>
      <BottomSheet visible={editing} onClose={() => setEditing(false)} title={t('chat.editGroup')}>
        {c ? (
          <SchemaForm
            key={`${c.id}:${c.title ?? ''}:${c.description ?? ''}:${c.picture ?? ''}`}
            initial={{ title: c.title ?? '', description: c.description ?? '', picture_path: c.picture ?? '' }}
            fields={[
              { name: 'title', label: t('chat.groupName'), placeholder: t('chat.groupNamePlaceholder'), required: true, min: 1, max: 60, icon: 'users' },
              { name: 'picture_path', type: 'image', label: t('chat.groupPicture'), bucket: 'media', aspect: [1, 1] },
              { name: 'description', type: 'area', label: t('chat.groupDescription'), max: 300 },
            ]}
            submitLabel={t('common.save')}
            onSubmit={async (v) => {
              const r = await call('update_group', { p_id: id, p: v });
              if (r.ok) {
                setEditing(false);
                toast.success(t('common.saved'));
                await refresh('get_conversation', 'my_conversations');
              }
              return r;
            }}
          />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}
