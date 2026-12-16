import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { Badge } from './Badge';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

export type PromptCardProps = {
  text: string;
  day: number;
  hostName?: string | null;
  isHost?: boolean;
  theme?: string | null;
  cta?: string;
  onPress?: () => void;
  testID?: string;
};

export function PromptCard({ text, day, hostName, isHost, theme, cta, onPress, testID = 'prompt-card' }: PromptCardProps) {
  return (
    <View style={styles.card} testID={testID}>
      <LinearGradient colors={gradients.glow} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.meta}>
        <Badge label={t('common.day', { n: day })} icon="sparkles" />
        {theme ? <Badge label={theme} tone="muted" /> : null}
      </View>
      <Icon name="quote" size={24} color="primary" />
      <Text variant="h2" accessibilityRole="header">
        {text}
      </Text>
      {hostName ? (
        <Text variant="caption" color="textMuted">
          {isHost ? t('prompt.hostYou') : t('prompt.hostBy', { name: hostName })}
        </Text>
      ) : null}
      {cta && onPress ? <Button leadingIcon="edit" title={cta} onPress={onPress} size="md" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surfaceRaised, borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderStrong, padding: 18, gap: 12, overflow: 'hidden' },
  meta: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
