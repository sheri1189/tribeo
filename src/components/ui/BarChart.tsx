import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { Text } from './Text';

export type Bar = { key: string; label: string; value: number; highlight?: boolean };

/** Vertical bars with the value on top. `highlight` marks the viewer's own days. */
export function BarChart({ bars, max, height = 110 }: { bars: Bar[]; max: number; height?: number }) {
  const top = Math.max(1, max);
  return (
    <View style={styles.row}>
      {bars.map((b) => (
        <View key={b.key} style={styles.col} accessible accessibilityLabel={`${b.label}: ${b.value}`}>
          <Text variant="caption" color="textSecondary" tabular>{b.value}</Text>
          <View style={[styles.track, { height }]}>
            <LinearGradient
              colors={b.highlight ? gradients.brand : gradients.dim}
              style={[styles.bar, { height: Math.max(4, (Math.min(b.value, top) / top) * height) }]}
            />
          </View>
          <Text variant="caption" color="textMuted">{b.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  track: { alignSelf: 'stretch', justifyContent: 'flex-end', backgroundColor: colors.surfaceRaised, borderRadius: 8, overflow: 'hidden' },
  bar: { alignSelf: 'stretch', borderRadius: 8 },
});
