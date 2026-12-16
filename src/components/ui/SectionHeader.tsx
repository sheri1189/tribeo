import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type SectionHeaderProps = { title: string; subtitle?: string; icon?: IconName; actionLabel?: string; onAction?: () => void };

export function SectionHeader({ title, subtitle, icon, actionLabel, onAction }: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      {icon ? (
        <View style={styles.badge}>
          <Icon name={icon} size={18} color="primary" />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text variant="h3" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10} style={styles.action}>
          <Text variant="bodySmall" color="primary">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  badge: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryFaint },
  text: { flex: 1, gap: 2 },
  action: { minHeight: 44, justifyContent: 'center' },
});
