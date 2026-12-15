import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/colors';

export type ProgressBarProps = { progress: number; height?: number; label?: string; testID?: string };

export function ProgressBar({ progress, height = 8, label, testID = 'progress-bar' }: ProgressBarProps) {
  const p = useSharedValue(0);
  const reduce = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, progress));
  useEffect(() => {
    p.value = withTiming(clamped, { duration: reduce ? 0 : 400 });
  }, [clamped, p, reduce]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { height, borderRadius: height / 2 }]}
    >
      <Animated.View style={[styles.fill, { borderRadius: height / 2 }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary },
});
