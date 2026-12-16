import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, type ColorToken } from '@/theme/colors';
import { fill } from '@/theme/spacing';
import { Text } from './Text';

/** Full ring showing value of total, with the numbers in the middle. */
export function DonutChart({ value, total, label, size = 96, color = 'primary' }: { value: number; total: number; label: string; size?: number; color?: ColorToken }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar" accessibilityLabel={`${label}: ${value}/${total}`}>
      <Svg width={size} height={size} style={styles.turn}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceHigh} strokeWidth={stroke} fill="none" />
        {p > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors[color] as string} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} /> : null}
      </Svg>
      <View style={styles.center}>
        <Text variant="h3" tabular>{value}/{total}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ turn: { transform: [{ rotate: '-90deg' }] }, center: { ...fill, alignItems: 'center', justifyContent: 'center' } });
