import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/colors';
import { fill, spacing } from '@/theme/spacing';
import { t } from '@/i18n';
import { Text } from './Text';

function Dot({ index, size }: { index: number; size: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduce) p.value = withDelay(index * 130, withRepeat(withSequence(withTiming(1, { duration: 390 }), withTiming(0, { duration: 390 })), -1));
  }, [index, p, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + p.value * 0.65, transform: [{ scale: 0.7 + p.value * 0.6 }] }));
  const dot = size * 0.18;
  const a = (index / 6) * Math.PI * 2 - Math.PI / 2;
  const r = (size - dot) / 2 - 3;
  return (
    <Animated.View
      style={[{ position: 'absolute', width: dot, height: dot, borderRadius: dot / 2, backgroundColor: index % 3 === 0 ? colors.accent : colors.primary, left: size / 2 + Math.cos(a) * r - dot / 2, top: size / 2 + Math.sin(a) * r - dot / 2 }, style]}
    />
  );
}

/** A group gathering round a table: dots lighting up in turn. */
export function Loader({ size = 64, full, label }: { size?: number; full?: boolean; label?: string }) {
  return (
    <View style={[styles.wrap, full && styles.full]} accessibilityRole="progressbar" accessibilityLabel={label ?? t('common.loading')} testID="loader">
      <View style={{ width: size, height: size }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <Dot key={i} index={i} size={size} />)}
      </View>
      {label ? <Text variant="caption" color="textMuted">{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  full: { ...fill, backgroundColor: colors.bg },
});
