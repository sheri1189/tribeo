import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { confirm } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Loader } from '@/components/ui/Loader';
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

const PAGE_SIZE = 40;

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatInner key={id} id={id} />;
}

function ChatInner({ id }: { id: string }) {
  const router = useRouter();
  const userId = useAuth((s) => s.session?.user.id) as string;
  const firstName = useAuth((s) => s.account?.first_name) ?? '';
  const [older, setOlder] = useState<Message[]>([]);
  const [hasMoreState, setHasMoreState] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [selected, setSelected] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [typingBy, setTypingBy] = useState<string | null>(null);
  const info = useRpc<ConversationDetail>('get_conversation', { p_id: id }, { refetchInterval: 30_000 });
  const messages = useRpc<Message[]>('list_messages', { p_id: id, p_before: null, p_limit: PAGE_SIZE }, { refetchInterval: 15_000 });
  const trimmedSearch = search?.trim() ?? '';
  const searchResults = useRpc<Message[]>('search_messages', { p_id: id, p_query: trimmedSearch, p_limit: 50 }, { enabled: Boolean(trimmedSearch) });
  useLive('messages', ['list_messages', 'my_conversations'], `conversation_id=eq.${id}`);
  useLive('message_reactions', ['list_messages']);
  useLive('conversation_members', ['get_conversation', 'list_messages'], `conversation_id=eq.${id}`);

  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyped = useRef(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const c = supabase
      .channel(`typing:${id}`)
      .on('broadcast', { event: 'typing' }, (msg) => {
        const payload = msg.payload as { userId?: string; name?: string } | undefined;
        if (payload?.userId === userId) return;
        setTypingBy(payload?.name || '');
        clearTimeout(timer);
        timer = setTimeout(() => setTypingBy(null), 3000);
      })
      .subscribe();
    channel.current = c;
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(c);
    };
  }, [id, userId]);

  const onTyping = () => {
    if (!info.data?.show_typing || Date.now() - lastTyped.current < 2000) return;
    lastTyped.current = Date.now();
    void channel.current?.send({ type: 'broadcast', event: 'typing', payload: { userId, name: firstName } });
  };

  const newest = messages.data?.[0]?.id;
  useEffect(() => {
    if (newest) void call('mark_read', { p_id: id }).then(() => refresh('my_conversations'));
  }, [id, newest]);

  const combined = useMemo(() => {
    const head = messages.data ?? [];
    if (!older.length) return head;
    const seen = new Set(head.map((m) => m.id));
    return [...head, ...older.filter((m) => !seen.has(m.id))];
  }, [messages.data, older]);

  const hasMore = hasMoreState ?? ((messages.data?.length ?? 0) >= PAGE_SIZE || older.length > 0);

  const loadMore = async () => {
    if (trimmedSearch || loadingMore || !hasMore || !combined.length) return;
    const oldest = combined[combined.length - 1];
    if (!oldest) return;
    setLoadingMore(true);
    const r = await call<Message[]>('list_messages', { p_id: id, p_before: oldest.created_at, p_limit: PAGE_SIZE });
    if (r.ok) {
      setHasMoreState(r.data.length >= PAGE_SIZE);
      setOlder((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...r.data.filter((m) => !seen.has(m.id))];
      });
    } else toast.error(r.message);
    setLoadingMore(false);
  };

  const run = async (fn: string, args: Record<string, unknown>) => {
    setSelected(null);
    const r = await call(fn, args);
    if (!r.ok) toast.error(r.message);
    setOlder([]);
    setHasMoreState(null);
    await refresh('list_messages', 'my_conversations');
  };

  const c = info.data;
  const subtitle = typingBy !== null && c?.show_typing
    ? (c.kind !== 'direct' && typingBy ? t('chat.typingUser', { name: typingBy }) : t('chat.typing'))
    : c?.kind === 'direct'
      ? c.online ? t('chat.online') : c.last_seen ? t('chat.lastSeen', { at: formatDateTime(c.last_seen) }) : ''
      : c ? t('chat.members', { n: c.members.length }) : '';
  const shown = trimmedSearch ? searchResults.data : combined;
  const listLoading = trimmedSearch ? searchResults.isPending : messages.isPending;
  const listError = trimmedSearch ? searchResults.error : messages.data ? null : messages.error;
  const retryList = () => void (trimmedSearch ? searchResults.refetch() : messages.refetch());
  const startCall = (kind: 'voice' | 'video') => {
    router.push({ pathname: '/(main)/call', params: { conversation: id, kind } } as never);
  };

  const canEditSelected = Boolean(
    selected?.mine && selected.kind === 'text' && now - new Date(selected.created_at).getTime() < 900_000,
  );
  const canDeleteSelectedForEveryone = Boolean(
    selected && ((selected.mine && now - new Date(selected.created_at).getTime() < 3_600_000) || c?.can_remove_messages),
  );

  return (
    <Screen
      title={c?.title ?? t('chat.title')}
      scroll={false}
      testID="screen-chat"
      right={
        <>
          <IconButton icon="phone" label={t('calls.voice')} disabled={!c?.can_send} onPress={() => startCall('voice')} />
          <IconButton icon="video" label={t('calls.video')} disabled={!c?.can_send} onPress={() => startCall('video')} />
          <IconButton icon="search" label={t('common.search')} onPress={() => setSearch((s) => (s === null ? '' : null))} />
          <IconButton icon="info" label={t('chat.info')} onPress={() => router.push({ pathname: '/(main)/chat/info/[id]', params: { id } } as never)} testID="btn-chat-info" />
        </>
      }
    >
      {subtitle ? <Text variant="caption" color="textMuted">{subtitle}</Text> : null}
      {search !== null ? <SearchField onSearch={setSearch} /> : null}
      <View style={{ flex: 1 }}>
        <StateView loading={listLoading} error={listError} onRetry={retryList} skeleton={<SkeletonList />}>
          {shown?.length ? (
            <FlatList
              inverted
              data={shown}
              keyExtractor={(m) => m.id}
              contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
              keyboardShouldPersistTaps="handled"
              onEndReached={() => void loadMore()}
              onEndReachedThreshold={0.4}
              ListFooterComponent={loadingMore ? <Loader /> : undefined}
              renderItem={({ item }) => (
                <MessageBubble m={item} showSender={c?.kind !== 'direct'} onLongPress={() => { setNow(Date.now()); setSelected(item); }} onReact={(e) => void run('react_to_message', { p_id: item.id, p_emoji: e })} />
              )}
            />
          ) : (
            <EmptyState icon="chat" title={trimmedSearch ? t('common.noResults') : t('chat.empty')} />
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
        {canEditSelected ? <ListItem icon="edit" title={t('common.edit')} onPress={() => { setEditing(selected); setReplyTo(null); setSelected(null); }} /> : null}
        <ListItem icon="trash" title={t('chat.deleteForMe')} onPress={() => selected && void run('delete_message', { p_id: selected.id, p_for_everyone: false })} />
        {canDeleteSelectedForEveryone ? (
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
