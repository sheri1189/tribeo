import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/Text';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ListItem } from '@/components/ui/ListItem';
import { VoicePlayer } from '@/components/ui/VoicePlayer';
import { VoiceRecorder } from '@/components/ui/VoiceRecorder';
import { EmptyState } from '@/components/ui/EmptyState';
import { OfflineBanner } from '@/components/ui/Banner';
import { StateView } from '@/components/StateView';
import { toast } from '@/components/ui/Toast';
import { TextField } from '@/components/ui/TextField';
import { useMyCircles } from '@/features/pool/usePool';
import { useCircleHome } from '@/features/circle/useCircle';
import { useAuth } from '@/features/auth/useAuth';
import { useQuery } from '@tanstack/react-query';
import { signedUrl } from '@/lib/storage';
import { useDeleteMessage, useMessages, useSendMessage, type Message } from './api';
import { NotesInbox } from '@/features/appreciation/NotesInbox';
import { reportTarget } from '@/features/safety/report';
import { contactBlocked } from '@/lib/contactInfo';
import { t } from '@/i18n';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';

function VoiceBubble({ m }: { m: Message }) {
  const local = m.pending || !!m.media_path?.startsWith('file:');
  const q = useQuery({ queryKey: ['voice-msg', m.media_path], enabled: !!m.media_path && !local, staleTime: 50 * 60_000, queryFn: () => signedUrl('voice', m.media_path!, 3600) });
  const uri = local ? m.media_path : q.data;
  return uri ? <VoicePlayer uri={uri} /> : <Text variant="caption" color="textMuted">{t('common.loading')}</Text>;
}

/** Circle chat: realtime, optimistic sends, replies, voice notes (from Day 4), system messages, and a "Notes for you" tab. */
export function ThreadScreen() {
  const insets = useSafeAreaInsets();
  const circles = useMyCircles();
  const circle = circles.data?.find((c) => ['active', 'paused'].includes(c.my_status) && ['online_phase', 'season', 'permanent', 'paused'].includes(c.status));
  const uid = useAuth((s) => s.session?.user.id);
  const home = useCircleHome(circle?.id);
  const q = useMessages(circle?.id);
  const { send, dismiss } = useSendMessage(circle?.id ?? '');
  const del = useDeleteMessage(circle?.id ?? '');
  const [tab, setTab] = useState<'chat' | 'notes'>('chat');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [actions, setActions] = useState<Message | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const listRef = useRef<FlashListRef<Message>>(null);

  const people = useMemo(() => new Map((home.data?.members ?? []).map((m) => [m.user_id, m])), [home.data]);
  const byId = useMemo(() => new Map((q.data ?? []).map((m) => [m.id, m])), [q.data]);
  const day = home.data?.circle.day ?? 0;
  const visible = (q.data ?? []).filter((m) => !(m.user_id !== uid && m.moderation && m.moderation !== 'approved' && m.kind !== 'system'));

  if (!circle && !circles.isLoading) return <View style={styles.root}><EmptyState icon="circle" title={t('state.noCircleTitle')} message={t('state.noCircleBody')} /></View>;

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    if (contactBlocked(body, day)) return toast.error(t('today.err.contact_info_blocked'));
    send({ kind: 'text', body, replyTo: replyTo?.id });
    setText('');
    setReplyTo(null);
  };

  const renderItem = ({ item: m, index }: { item: Message; index: number }) => {
    if (m.kind === 'system') return <Text variant="caption" color="textMuted" align="center" style={styles.system}>{m.body}</Text>;
    const mine = m.user_id === uid;
    const p = m.user_id ? people.get(m.user_id) : undefined;
    const prev = visible[index - 1];
    const showName = !mine && (!prev || prev.user_id !== m.user_id || prev.kind === 'system');
    const parent = m.reply_to ? byId.get(m.reply_to) : undefined;
    return (
      <View style={[styles.row, mine && styles.rowMine]}>
        {!mine ? <View style={{ width: 32 }}>{showName ? <Avatar avatarKey={p?.avatar_key} size={32} /> : null}</View> : null}
        <Pressable
          onLongPress={() => !m.pending && setActions(m)}
          accessibilityRole="button"
          accessibilityLabel={`${p?.first_name ?? t('common.you')}: ${m.deleted_at ? t('thread.deleted') : (m.body ?? t('thread.voiceNote'))}`}
          accessibilityHint={t('thread.longPressHint')}
          style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther, m.pending && styles.pending]}
          testID={`msg-${m.id}`}
        >
          {showName ? <Text variant="caption" color="petal">{p?.first_name ?? ''}</Text> : null}
          {parent ? <View style={styles.quote}><Text variant="caption" color="textMuted" numberOfLines={1}>{parent.body ?? t('thread.voiceNote')}</Text></View> : null}
          {m.deleted_at ? <Text variant="body" color="textMuted">{t('thread.deleted')}</Text> : m.kind === 'voice' ? <VoiceBubble m={m} /> : <Text variant="body" color={mine ? 'textOnPrimary' : 'textPrimary'}>{m.body}</Text>}
          {m.failed ? (
            <Pressable onPress={() => { dismiss(m.id); if (m.kind === 'text' && m.body) send({ kind: 'text', body: m.body, replyTo: m.reply_to }); }} accessibilityRole="button">
              <Text variant="caption" color="danger">{t('thread.failed')}</Text>
            </Pressable>
          ) : null}
          {m.moderation && m.moderation !== 'approved' && mine ? <Text variant="caption" color="warning">{t('thread.underReview')}</Text> : null}
        </Pressable>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={[styles.root, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="screen-thread">
      <View style={styles.head}>
        <Text variant="h2" accessibilityRole="header">{circle?.name ?? t('tabs.thread')}</Text>
        <SegmentedControl segments={[{ value: 'chat', label: t('thread.chat') }, { value: 'notes', label: t('thread.notes') }]} value={tab} onChange={setTab} testID="seg-thread" />
      </View>
      <OfflineBanner />
      {tab === 'notes' ? (
        <NotesInbox />
      ) : (
        <>
          <View style={{ flex: 1 }}>
            <StateView loading={q.isLoading || circles.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={visible.length === 0} emptyProps={{ icon: 'tabThread', title: t('thread.emptyTitle'), message: t('thread.emptyBody') }}>
              <FlashList
                ref={listRef}
                data={visible}
                keyExtractor={(m) => m.id}
                renderItem={renderItem}
                maintainVisibleContentPosition={{ autoscrollToBottomThreshold: 0.3, startRenderingFromBottom: true }}
                contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}
                keyboardShouldPersistTaps="handled"
              />
            </StateView>
          </View>
          {replyTo ? (
            <View style={styles.replyBar}>
              <Text variant="caption" color="textSecondary" numberOfLines={1} style={{ flex: 1 }}>{t('thread.replyingTo', { name: people.get(replyTo.user_id ?? '')?.first_name ?? '' })}: {replyTo.body ?? t('thread.voiceNote')}</Text>
              <IconButton icon="close" label={t('thread.cancelReply')} onPress={() => setReplyTo(null)} size={18} />
            </View>
          ) : null}
          <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
            {day >= 4 ? <IconButton icon="mic" label={t('thread.recordVoice')} onPress={() => setVoiceOpen(true)} testID="btn-voice-msg" /> : null}
            <View style={{ flex: 1 }}>
              <TextField value={text} onChangeValue={setText} placeholder={t('forms.message.placeholder')} multiline maxLength={2000} testID="message-input" accessibilityLabel={t('forms.message.placeholder')} />
            </View>
            <IconButton icon="send" label={t('common.send')} onPress={submit} filled disabled={!text.trim()} testID="btn-send" />
          </View>
        </>
      )}
      <BottomSheet visible={!!actions} onClose={() => setActions(null)} title={t('thread.actions')}>
        {actions ? (
          <View style={{ paddingBottom: spacing.xl }}>
            <ListItem icon="reply" title={t('thread.reply')} onPress={() => { setReplyTo(actions); setActions(null); }} />
            {actions.user_id === uid && !actions.deleted_at ? (
              <ListItem icon="trash" title={t('common.delete')} destructive onPress={() => { const id = actions.id; setActions(null); del.mutate(id, { onError: () => toast.error(t('thread.deleteExpired')) }); }} />
            ) : null}
            {actions.user_id !== uid && actions.user_id ? <ListItem icon="report" title={t('safety.report')} onPress={() => { const a = actions; setActions(null); reportTarget({ type: 'message', id: a.id, userId: a.user_id!, circleId: a.circle_id }); }} /> : null}
          </View>
        ) : null}
      </BottomSheet>
      <BottomSheet visible={voiceOpen} onClose={() => setVoiceOpen(false)} title={t('thread.recordVoice')}>
        <View style={{ paddingBottom: spacing.xl }}>
          <VoiceRecorder onSubmit={(r) => { send({ kind: 'voice', uri: r.uri, durationSec: r.durationSec, replyTo: replyTo?.id }); setReplyTo(null); setVoiceOpen(false); }} />
        </View>
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  system: { marginVertical: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginVertical: 3 },
  rowMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '78%', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.card - 6, gap: 2 },
  bubbleMine: { backgroundColor: colors.buttonFrom },
  bubbleOther: { backgroundColor: colors.surfaceHigh },
  pending: { opacity: 0.6 },
  quote: { borderStartWidth: 2, borderStartColor: colors.primary, paddingStart: spacing.sm },
  replyBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
