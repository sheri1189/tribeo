import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { fill } from '@/theme/spacing';
import { colors } from '@/theme/colors';

export type ProgressArcProps = { progress: number; size?: number; stroke?: number; children?: React.ReactNode; label?: string; testID?: string };

/** Day-N progress arc (270° sweep) used for the Day-30 unlock and the voice recorder ring. */
export function ProgressArc({ progress, size = 120, stroke = 8, children, label, testID = 'progress-arc' }: ProgressArcProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sweep = 0.75;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View
      style={{ width: size, height: size }}
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
    >
      <Svg width={size} height={size} style={styles.rot}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceHigh} strokeWidth={stroke} fill="none" strokeDasharray={`${c * sweep} ${c}`} strokeLinecap="round" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.primary} strokeWidth={stroke} fill="none" strokeDasharray={`${c * sweep * p} ${c}`} strokeLinecap="round" />
      </Svg>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  rot: { transform: [{ rotate: '135deg' }] },
  center: { ...fill, alignItems: 'center', justifyContent: 'center' },
});
