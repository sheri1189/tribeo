import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow } from '@/components/PersonRow';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/useAuth';
import type { ConversationDetail } from '@/features/chat/types';
import { FriendPicker } from '@/features/social/FriendPicker';
import { call, refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

export default function ChatInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuth((s) => s.session?.user.id);
  const info = useRpc<ConversationDetail>('get_conversation', { p_id: id });
  const [add, setAdd] = useState<string[]>([]);
  const c = info.data;
  const admin = c?.kind === 'group' && c.my_role === 'admin';
  const run = async (fn: string, args: Record<string, unknown>) => {
    const r = await call(fn, args);
    if (!r.ok) toast.error(r.message);
    await refresh('get_conversation', 'my_conversations');
    return r.ok;
  };

  return (
    <Screen title={c?.title ?? t('chat.info')} testID="screen-chat-info">
      <StateView loading={info.isPending} error={info.error} onRetry={() => void info.refetch()}>
        {c ? (
          <>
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
            {c.kind === 'group' ? (
              <Button title={t('chat.leave')} leadingIcon="leave" variant="danger" size="md" onPress={async () => {
                if ((await confirm({ title: t('chat.leave'), destructive: true, icon: 'leave' })) && (await run('leave_group', { p_id: id }))) router.replace('/(main)' as never);
              }} />
            ) : null}
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}
