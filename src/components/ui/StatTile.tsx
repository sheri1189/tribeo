import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, type Accent, accents } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function StatTile({ icon, value, label, accent = 'primary' }: { icon: IconName; value: string; label: string; accent?: Accent }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={[styles.icon, { backgroundColor: accents[accent].soft }]}>
        <Icon name={icon} size={20} color={accents[accent].color} />
      </View>
      <Text variant="h2">{value}</Text>
      <Text variant="caption" color="textMuted">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.lg, gap: 4 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
