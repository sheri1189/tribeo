import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { VoicePlayer } from './VoicePlayer';

export type AnswerKind = 'text' | 'voice' | 'photo' | 'video';
export type AnswerCardProps = {
  name: string;
  avatarKey?: string | null;
  index: number;
  kind: AnswerKind;
  body?: string | null;
  mediaUrl?: string | null;
  durationSec?: number | null;
  isLate?: boolean;
  isYou?: boolean;
  /** Plays the 600ms reveal (blur-to-clear approximated by fade + scale) with a soft haptic. */
  reveal?: boolean;
  revealDelayMs?: number;
  onAppreciate?: () => void;
  appreciated?: boolean;
  onReport?: () => void;
  testID?: string;
};

export function AnswerCard({
  name, avatarKey, index, kind, body, mediaUrl, durationSec, isLate, isYou, reveal, revealDelayMs = 0, onAppreciate, appreciated, onReport, testID,
}: AnswerCardProps) {
  const p = useSharedValue(reveal ? 0 : 1);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!reveal) return;
    p.value = reduce ? 1 : withDelay(revealDelayMs, withTiming(1, { duration: 600 }, () => undefined));
    const id = setTimeout(() => haptics.light(), revealDelayMs + 300);
    return () => clearTimeout(id);
  }, [reveal, revealDelayMs, reduce, p]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.15 + 0.85 * p.value, transform: [{ scale: 0.96 + 0.04 * p.value }] }));
  return (
    <Animated.View style={[styles.card, anim]} testID={testID ?? `answer-${index}`}>
      <View style={styles.head}>
        <Avatar avatarKey={avatarKey} size={40} memberIndex={index} />
        <View style={styles.headText}>
          <Text variant="bodyStrong">{isYou ? t('common.you') : name}</Text>
        </View>
        {isLate ? <Badge label={t('common.late')} tone="muted" /> : null}
        {!isYou && onReport ? <IconButton icon="report" label={t('safety.report')} size={18} onPress={onReport} testID={`report-${index}`} /> : null}
      </View>
      {kind === 'text' && body ? <Text variant="body">{body}</Text> : null}
      {kind === 'voice' && mediaUrl ? <VoicePlayer uri={mediaUrl} durationSec={durationSec ?? undefined} /> : null}
      {kind === 'photo' && mediaUrl ? <Image source={{ uri: mediaUrl }} style={styles.photo} contentFit="cover" transition={400} accessibilityLabel={`${name}`} /> : null}
      {kind !== 'text' && body ? (
        <Text variant="bodySmall" color="textSecondary">
          {body}
        </Text>
      ) : null}
      {!isYou && onAppreciate ? (
        <Button
          title={appreciated ? t('answers.appreciated') : t('answers.appreciate')}
          leadingIcon="appreciation"
          variant="secondary"
          size="sm"
          fullWidth={false}
          disabled={appreciated}
          onPress={onAppreciate}
          testID={`appreciate-${index}`}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.input, backgroundColor: colors.surfaceRaised },
});
