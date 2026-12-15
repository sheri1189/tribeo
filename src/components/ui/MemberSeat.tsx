import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { Avatar } from './Avatar';
import { Chip } from './Chip';
import { Text } from './Text';

export type MemberSeatProps = {
  name: string;
  avatarKey?: string | null;
  index: number;
  sharedInterests?: string[];
  whyFit?: string | null;
  /** When false the seat is an empty placeholder (waiting to join). */
  revealed?: boolean;
  delayMs?: number;
  isYou?: boolean;
  testID?: string;
};

/** A member card for the Circle Reveal. Joins with a spring, staggered by `delayMs`. */
export function MemberSeat({ name, avatarKey, index, sharedInterests = [], whyFit, revealed = true, delayMs = 0, isYou, testID }: MemberSeatProps) {
  const s = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    s.value = revealed ? (reduce ? 1 : withDelay(delayMs, withSpring(1, { damping: 14, stiffness: 140 }))) : 0;
  }, [revealed, delayMs, reduce, s]);
  const anim = useAnimatedStyle(() => ({ opacity: s.value, transform: [{ scale: 0.8 + 0.2 * s.value }, { translateY: (1 - s.value) * 16 }] }));
  return (
    <Animated.View style={[styles.card, anim]} testID={testID ?? `member-seat-${index}`}>
      <Avatar avatarKey={avatarKey} size={56} memberIndex={index} />
      <View style={styles.body}>
        <Text variant="h3">{isYou ? `${name} · you` : name}</Text>
        {sharedInterests.length ? (
          <View style={styles.chips}>
            {sharedInterests.slice(0, 3).map((i) => (
              <Chip key={i} label={i} tone="soft" />
            ))}
          </View>
        ) : null}
        {whyFit ? (
          <Text variant="bodySmall" color="textSecondary">
            {whyFit}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 14, backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 14 },
  body: { flex: 1, gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
