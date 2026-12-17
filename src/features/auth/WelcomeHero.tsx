import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { Icon, type IconName } from '@/components/ui/Icon';
import { colors, gradients, type ColorToken } from '@/theme/colors';
import { fill } from '@/theme/spacing';

const SIZE = 260;
const NODE = 52;
const R = SIZE / 2 - NODE / 2 - 4;
const NODES: { icon: IconName; color: ColorToken }[] = [
  { icon: 'cafe', color: 'accent' }, { icon: 'users', color: 'primary' }, { icon: 'music', color: 'secondary' },
  { icon: 'food', color: 'warning' }, { icon: 'footsteps', color: 'success' },
];
const seats = NODES.map((_, i) => {
  const a = (i / NODES.length) * Math.PI * 2 - Math.PI / 2;
  return { x: SIZE / 2 + Math.cos(a) * R, y: SIZE / 2 + Math.sin(a) * R };
});

/** The mark: a table pin in the middle, the things people meet over around it. Decorative. */
export function WelcomeHero() {
  const reduce = useReducedMotion();
  const beat = useSharedValue(0);
  useEffect(() => {
    if (!reduce) beat.value = withRepeat(withTiming(1, { duration: 1600 }), -1, true);
  }, [reduce, beat]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: 1 + beat.value * 0.06 }] }));

  return (
    <View style={styles.box} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.borderStrong} strokeWidth={1.5} strokeDasharray="3 7" fill="none" />
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R * 0.6} fill={colors.primaryFaint} />
        {seats.map((s, i) => <Line key={i} x1={SIZE / 2} y1={SIZE / 2} x2={s.x} y2={s.y} stroke={colors.border} strokeWidth={1.5} />)}
      </Svg>
      {seats.map((s, i) => (
        <View key={i} style={[styles.node, { left: s.x - NODE / 2, top: s.y - NODE / 2 }]}>
          <Icon name={NODES[i]!.icon} size={24} color={NODES[i]!.color} />
        </View>
      ))}
      <View style={styles.center}>
        <Animated.View style={pulse}>
          <LinearGradient colors={gradients.brand} style={styles.core}>
            <Icon name="city" size={36} color="textOnPrimary" />
          </LinearGradient>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: SIZE, height: SIZE, direction: 'ltr' },
  node: { position: 'absolute', width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  center: { ...fill, alignItems: 'center', justifyContent: 'center' },
  core: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
});
