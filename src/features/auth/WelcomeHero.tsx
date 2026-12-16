import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { Avatar } from '@/components/ui/Avatar';
import { AVATAR_KEYS } from '@/components/ui/avatars';
import { Icon } from '@/components/ui/Icon';
import { colors, gradients } from '@/theme/colors';
import { fill } from '@/theme/spacing';

const SIZE = 290;
const SEAT = 58;
const R = SIZE / 2 - SEAT / 2 - 4;
const seats = [0, 1, 2, 3, 4, 5].map((i) => {
  const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
  return { x: SIZE / 2 + Math.cos(a) * R, y: SIZE / 2 + Math.sin(a) * R };
});

/** Six people connected around one heart, slowly turning. Decorative. */
export function WelcomeHero() {
  const reduce = useReducedMotion();
  const turn = useSharedValue(0);
  const beat = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    turn.value = withRepeat(withTiming(360, { duration: 60_000, easing: Easing.linear }), -1);
    beat.value = withRepeat(withTiming(1, { duration: 1400 }), -1, true);
  }, [reduce, turn, beat]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-turn.value}deg` }] }));
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: 1 + beat.value * 0.08 }] }));

  return (
    <View style={styles.box} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[styles.box, spin]}>
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.borderStrong} strokeWidth={1.5} strokeDasharray="3 7" fill="none" />
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R * 0.62} fill={colors.primaryFaint} />
          {seats.map((s, i) => <Line key={i} x1={SIZE / 2} y1={SIZE / 2} x2={s.x} y2={s.y} stroke={colors.members[i]} strokeWidth={1.5} opacity={0.45} />)}
        </Svg>
        {seats.map((s, i) => (
          <Animated.View key={i} style={[styles.seat, { left: s.x - SEAT / 2, top: s.y - SEAT / 2, borderColor: colors.members[i] }, upright]}>
            <Avatar avatarKey={AVATAR_KEYS[(i * 2) % 12]} size={SEAT - 8} />
          </Animated.View>
        ))}
      </Animated.View>
      <View style={styles.center}>
        <Animated.View style={pulse}>
          <LinearGradient colors={gradients.brand} style={styles.heart}>
            <Icon name="heart" size={36} color="textOnPrimary" />
          </LinearGradient>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: SIZE, height: SIZE, direction: 'ltr' },
  seat: { position: 'absolute', width: SEAT, height: SEAT, borderRadius: SEAT / 2, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  center: { ...fill, alignItems: 'center', justifyContent: 'center' },
  heart: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
});
