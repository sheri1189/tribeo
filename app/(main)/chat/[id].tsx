import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { confirm } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SearchField } from '@/components/ui/SearchField';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/useAuth';
import { Composer } from '@/features/chat/Composer';
import { MessageBubble } from '@/features/chat/MessageBubble';
import { REACTIONS, type ConversationDetail, type Message } from '@/features/chat/types';
import { formatDateTime } from '@/lib/format';
import { call, refresh, useRpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const userId = useAuth((s) => s.session?.user.id) as string;
  const [limit, setLimit] = useState(40);
  const [search, setSearch] = useState<string | null>(null);
  const [selected, setSelected] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [typing, setTyping] = useState(false);
  const info = useRpc<ConversationDetail>('get_conversation', { p_id: id }, { refetchInterval: 30_000 });
  const messages = useRpc<Message[]>('list_messages', { p_id: id, p_before: null, p_limit: limit }, { refetchInterval: 15_000 });
  useLive('messages', ['list_messages', 'my_conversations'], `conversation_id=eq.${id}`);
  useLive('message_reactions', ['list_messages']);

  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyped = useRef(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const c = supabase
      .channel(`typing:${id}`)
      .on('broadcast', { event: 'typing' }, () => {
        setTyping(true);
        clearTimeout(timer);
        timer = setTimeout(() => setTyping(false), 3000);
      })
      .subscribe();
    channel.current = c;
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(c);
    };
  }, [id]);
  const onTyping = () => {
    if (!info.data?.show_typing || Date.now() - lastTyped.current < 2000) return;
    lastTyped.current = Date.now();
    void channel.current?.send({ type: 'broadcast', event: 'typing', payload: {} });
  };

  const newest = messages.data?.[0]?.id;
  useEffect(() => {
    if (newest) void call('mark_read', { p_id: id }).then(() => refresh('my_conversations'));
  }, [id, newest]);

  const run = async (fn: string, args: Record<string, unknown>) => {
    setSelected(null);
    const r = await call(fn, args);
    if (!r.ok) toast.error(r.message);
    await refresh('list_messages');
  };
  const c = info.data;
  const subtitle = typing
    ? t('chat.typing')
    : c?.kind === 'direct'
      ? c.online ? t('chat.online') : c.last_seen ? t('chat.lastSeen', { at: formatDateTime(c.last_seen) }) : ''
      : c ? t('chat.members', { n: c.members.length }) : '';
  const shown = search ? messages.data?.filter((m) => m.body?.toLowerCase().includes(search.toLowerCase())) : messages.data;
  const startCall = (kind: 'voice' | 'video') => router.push({ pathname: '/(main)/call', params: { conversation: id, kind } } as never);

  return (
    <Screen
      title={c?.title ?? t('chat.title')}
      scroll={false}
      testID="screen-chat"
      right={
        <>
          <IconButton icon="phone" label={t('calls.voice')} onPress={() => startCall('voice')} />
          <IconButton icon="video" label={t('calls.video')} onPress={() => startCall('video')} />
          <IconButton icon="search" label={t('common.search')} onPress={() => setSearch((s) => (s === null ? '' : null))} />
          <IconButton icon="info" label={t('chat.info')} onPress={() => router.push({ pathname: '/(main)/chat/info/[id]', params: { id } } as never)} testID="btn-chat-info" />
        </>
      }
    >
      <Text variant="caption" color="textMuted">{subtitle}</Text>
      {search !== null ? <SearchField onSearch={setSearch} /> : null}
      <View style={{ flex: 1 }}>
        <StateView loading={messages.isPending} error={messages.data ? null : messages.error} onRetry={() => void messages.refetch()} skeleton={<SkeletonList />}>
          {shown?.length ? (
            <FlatList
              inverted
              data={shown}
              keyExtractor={(m) => m.id}
              contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
              keyboardShouldPersistTaps="handled"
              onEndReached={() => (messages.data?.length ?? 0) >= limit && limit < 100 && setLimit(100)}
              renderItem={({ item }) => (
                <MessageBubble m={item} showSender={c?.kind !== 'direct'} onLongPress={() => setSelected(item)} onReact={(e) => void run('react_to_message', { p_id: item.id, p_emoji: e })} />
              )}
            />
          ) : (
            <EmptyState icon="tabThread" title={t('chat.empty')} />
          )}
        </StateView>
      </View>
      {c && !c.can_send ? (
        <Text variant="bodySmall" color="textMuted" align="center">{t('chat.cannotSend')}</Text>
      ) : (
        <Composer conversationId={id} userId={userId} members={c?.members ?? []} replyTo={replyTo} editing={editing} onDone={() => { setReplyTo(null); setEditing(null); }} onTyping={onTyping} />
      )}
      <BottomSheet visible={!!selected} onClose={() => setSelected(null)} title={t('chat.actions')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {REACTIONS.map((e) => (
            <Pressable key={e} style={{ minWidth: 44, minHeight: 44, alignItems: 'center' }} onPress={() => selected && void run('react_to_message', { p_id: selected.id, p_emoji: e })}>
              <Text variant="h2">{e}</Text>
            </Pressable>
          ))}
        </View>
        <ListItem icon="reply" title={t('chat.reply')} onPress={() => { setReplyTo(selected); setEditing(null); setSelected(null); }} />
        {selected?.mine && selected.kind === 'text' ? <ListItem icon="edit" title={t('common.edit')} onPress={() => { setEditing(selected); setReplyTo(null); setSelected(null); }} /> : null}
        <ListItem icon="trash" title={t('chat.deleteForMe')} onPress={() => selected && void run('delete_message', { p_id: selected.id, p_for_everyone: false })} />
        {selected?.mine || c?.kind === 'tribe' ? (
          <ListItem icon="trash" destructive title={t('chat.deleteForEveryone')} onPress={async () => {
            const m = selected;
            setSelected(null);
            if (m && (await confirm({ title: t('chat.deleteForEveryone'), destructive: true, icon: 'trash' }))) await run('delete_message', { p_id: m.id, p_for_everyone: true });
          }} />
        ) : null}
        {selected && !selected.mine ? (
          <ListItem icon="report" title={t('report.title')} onPress={() => {
            const m = selected;
            setSelected(null);
            router.push({ pathname: '/(main)/report', params: { type: 'message', id: m.id, user: m.sender_id } } as never);
          }} />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}
