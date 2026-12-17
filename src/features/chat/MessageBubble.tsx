import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatTime } from '@/lib/format';
import { signedUrl } from '@/lib/storage';
import { useSignedUrl } from '@/features/onboarding/photos';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import type { Attachment, Message } from './types';

function Voice({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const toggle = async () => {
    if (!url) {
      const u = await signedUrl('chat', path);
      setUrl(u);
      if (u) player.replace(u);
      player.play();
    } else if (status.playing) player.pause();
    else {
      if (status.didJustFinish) void player.seekTo(0);
      player.play();
    }
  };
  return (
    <Pressable onPress={() => void toggle()} style={styles.file} accessibilityRole="button" accessibilityLabel={t('chat.playVoice')}>
      <Icon name={status.playing ? 'pause' : 'play'} color="primary" />
      <Text variant="bodySmall">{t('chat.voice')}</Text>
    </Pressable>
  );
}

function FileView({ a }: { a: Attachment }) {
  const uri = useSignedUrl('chat', a.path);
  if (a.mime_type.startsWith('image/')) {
    return <Image source={uri ? { uri } : null} style={styles.image} contentFit="cover" accessibilityLabel={t('chat.photo')} />;
  }
  if (a.mime_type.startsWith('audio/')) return <Voice path={a.path} />;
  return (
    <Pressable onPress={() => uri && void Linking.openURL(uri)} style={styles.file} accessibilityRole="link">
      <Icon name={a.mime_type.startsWith('video/') ? 'video' : 'document'} color="primary" />
      <Text variant="bodySmall" numberOfLines={1}>{a.file_name ?? t('chat.file')}</Text>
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
  reply: { borderLeftWidth: 3, borderLeftColor: colors.primary, paddingLeft: 8 },
  image: { width: 220, height: 220, borderRadius: 12, backgroundColor: colors.surfaceHigh },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
  reactions: { flexDirection: 'row', gap: 4 },
  reaction: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
