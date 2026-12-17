import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, type ColorToken } from '@/theme/colors';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BadgeProps = { label: string; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'accent' | 'muted'; icon?: IconName; testID?: string };

const TONES: Record<NonNullable<BadgeProps['tone']>, { bg: string; fg: ColorToken }> = {
  primary: { bg: colors.primarySoft, fg: 'primary' },
  success: { bg: colors.successSoft, fg: 'success' },
  warning: { bg: colors.warningSoft, fg: 'warning' },
  danger: { bg: colors.dangerSoft, fg: 'danger' },
  accent: { bg: colors.accentSoft, fg: 'accent' },
  muted: { bg: colors.surfaceHigh, fg: 'textSecondary' },
};

export function Badge({ label, tone = 'primary', icon, testID }: BadgeProps) {
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]} testID={testID}>
      {icon ? <Icon name={icon} size={12} color={t.fg} /> : null}
      <Text variant="caption" color={t.fg}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 } });
