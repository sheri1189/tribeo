import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { haptics } from '@/lib/haptics';

export type CardProps = {
  children: React.ReactNode;
  onPress?: () => void;
  raised?: boolean;
  glow?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

/** Layered surface + 1px border + subtle top-left sheen. No drop shadows on dark UI (Section 8.1). */
export function Card({ children, onPress, raised, glow, style, accessibilityLabel, testID }: CardProps) {
  const body = (
    <View style={[styles.card, raised && styles.raised, glow && styles.glow, style]} testID={testID}>
      <LinearGradient colors={gradients.sheen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, overflow: 'hidden', gap: 8 },
  raised: { backgroundColor: colors.surfaceRaised },
  glow: { borderColor: colors.borderStrong, shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
