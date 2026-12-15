import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { Skeleton } from './Skeleton';
import { Text } from './Text';

export type LockedAnswerCardProps = { name: string; avatarKey?: string | null; index: number; answered: boolean; testID?: string };

/**
 * Placeholder for a member's answer you cannot read yet. It carries NO content — the database never returns
 * it before you answer (RLS), and this card only renders names + whether they've answered.
 */
export function LockedAnswerCard({ name, avatarKey, index, answered, testID }: LockedAnswerCardProps) {
  return (
    <View style={styles.card} testID={testID ?? `locked-${index}`} accessibilityLabel={`${name}: ${answered ? t('answers.lockedAnswered') : t('answers.lockedWaiting')}`}>
      <Avatar avatarKey={avatarKey} size={44} memberIndex={index} />
      <View style={styles.body}>
        <Text variant="bodyStrong">{name}</Text>
        <View style={styles.lines}>
          <Skeleton height={10} width="80%" />
          <Skeleton height={10} width="55%" />
        </View>
        <View style={styles.hint}>
          <Icon name="locked" size={14} color={answered ? 'primary' : 'textMuted'} />
          <Text variant="caption" color={answered ? 'blush' : 'textMuted'}>
            {answered ? t('answers.lockedAnswered') : t('answers.lockedWaiting')}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 14 },
  body: { flex: 1, gap: 8 },
  lines: { gap: 6 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
