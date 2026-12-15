import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, interpolateColor } from 'react-native-reanimated';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

export type SkeletonProps = { width?: DimensionValue; height?: number; radiusPx?: number; style?: StyleProp<ViewStyle> };

export function Skeleton({ width = '100%', height = 16, radiusPx = 8, style }: SkeletonProps) {
  const p = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!reduce) p.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [p, reduce]);
  const anim = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(p.value, [0, 1], [colors.surfaceRaised, colors.surfaceHigh]),
  }));
  return <Animated.View accessibilityLabel="Loading" style={[{ width, height, borderRadius: radiusPx }, anim, style]} />;
}

export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  return (
    <View style={styles.card} testID="skeleton-card">
      <View style={styles.row}>
        <Skeleton width={44} height={44} radiusPx={22} />
        <View style={styles.col}>
          <Skeleton width="55%" height={14} />
          <Skeleton width="30%" height={10} />
        </View>
      </View>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '70%' : '100%'} height={12} />
      ))}
    </View>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  col: { flex: 1, gap: 8 },
  list: { gap: 12 },
});
