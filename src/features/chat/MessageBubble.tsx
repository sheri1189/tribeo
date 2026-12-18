import React from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { VoicePlayer, formatSeconds } from '@/components/ui/VoicePlayer';
import { formatTime } from '@/lib/format';
import { useSignedUrl } from '@/features/onboarding/photos';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import type { Attachment, Message } from './types';

function formatBytes(bytes: number): string {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

function FileView({ a }: { a: Attachment }) {
  const uri = useSignedUrl('chat', a.path);
  const open = async () => {
    if (!uri) return;
    try {
      await Linking.openURL(uri);
    } catch {
      toast.error(t('common.genericError'));
    }
  };
  if (a.mime_type.startsWith('image/')) {
    return <Image source={uri ? { uri } : null} style={styles.image} contentFit="cover" accessibilityLabel={t('chat.photo')} />;
  }
  if (a.mime_type.startsWith('audio/')) {
    return uri ? (
      <VoicePlayer uri={uri} durationSec={a.duration_seconds ?? undefined} />
    ) : (
      <View style={styles.file}>
        <Icon name="play" color="primary" />
        <Text variant="bodySmall">{t('chat.voice')}</Text>
      </View>
    );
  }
  const meta = a.mime_type.startsWith('video/')
    ? [a.duration_seconds ? formatSeconds(a.duration_seconds) : null, formatBytes(a.size_bytes)].filter(Boolean).join(' · ')
    : formatBytes(a.size_bytes);
  return (
    <Pressable onPress={() => void open()} style={styles.file} accessibilityRole="link">
      <Icon name={a.mime_type.startsWith('video/') ? 'video' : 'document'} color="primary" />
      <View style={styles.fileMeta}>
        <Text variant="bodySmall" numberOfLines={1}>{a.file_name ?? (a.mime_type.startsWith('video/') ? t('chat.kind.video') : t('chat.file'))}</Text>
        <Text variant="caption" color="textMuted">{meta}</Text>
      </View>
    </Pressable>
  );
}

export function MessageBubble({ m, showSender, onLongPress, onReact }: { m: Message; showSender: boolean; onLongPress: () => void; onReact: (emoji: string) => void }) {
  return (
    <View style={[styles.row, m.mine && styles.mine]}>
      <Pressable onLongPress={m.deleted ? undefined : onLongPress} style={[styles.bubble, m.mine && styles.bubbleMine]} testID={`msg-${m.id}`}>
        {showSender && !m.mine ? <Text variant="caption" color="primary">{m.sender}</Text> : null}
        {m.reply ? (
          <View style={styles.reply}>
            <Text variant="caption" color="textMuted" numberOfLines={2}>{`${m.reply.sender ?? ''}: ${m.reply.text ?? t('chat.deleted')}`}</Text>
          </View>
        ) : null}
        {m.attachments.map((a) => <FileView key={a.path} a={a} />)}
        {m.deleted ? <Text variant="bodySmall" color="textMuted">{t('chat.deleted')}</Text> : m.body ? <Text variant="body">{m.body}</Text> : null}
        <Text variant="caption" color="textMuted">
          {[m.automated ? t('chat.automated') : null, m.edited ? t('chat.edited') : null, formatTime(m.created_at), m.status ? t(`chat.status.${m.status}`) : null].filter(Boolean).join(' · ')}
        </Text>
      </Pressable>
      {m.reactions.length ? (
        <View style={styles.reactions}>
          {m.reactions.map((r) => (
            <Pressable key={r.emoji} onPress={() => onReact(r.emoji)} style={[styles.reaction, r.mine && styles.bubbleMine]}>
              <Text variant="caption">{`${r.emoji} ${r.count}`}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-start', gap: 4 },
  mine: { alignItems: 'flex-end' },
  bubble: { maxWidth: '82%', padding: 10, gap: 4, borderRadius: 16, backgroundColor: colors.surfaceRaised },
  bubbleMine: { backgroundColor: colors.primarySoft },
  reply: { borderStartWidth: 3, borderStartColor: colors.primary, paddingStart: 8 },
  image: { width: 220, height: 220, borderRadius: 12, backgroundColor: colors.surfaceHigh },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, minWidth: 180 },
  fileMeta: { flex: 1, gap: 2 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  reaction: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
