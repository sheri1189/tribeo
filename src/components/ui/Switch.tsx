import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/colors';
import { haptics } from '@/lib/haptics';
import { Text } from './Text';

export type SwitchProps = { value: boolean; onChange: (v: boolean) => void; label?: string; description?: string; disabled?: boolean; testID?: string };

export function Switch({ value, onChange, label, description, disabled, testID = 'switch' }: SwitchProps) {
  const p = useSharedValue(value ? 1 : 0);
  const reduce = useReducedMotion();
  useEffect(() => {
    p.value = withTiming(value ? 1 : 0, { duration: reduce ? 0 : 180 });
  }, [value, p, reduce]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], [colors.surfaceHigh, colors.buttonFrom]) }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: p.value * 20 }] }));
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.select();
        onChange(!value);
      }}
      style={[styles.row, disabled && styles.disabled]}
    >
      {label ? (
        <View style={styles.text}>
          <Text variant="body">{label}</Text>
          {description ? (
            <Text variant="caption" color="textMuted">
              {description}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.thumb, thumb]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  text: { flex: 1 },
  track: { width: 48, height: 28, borderRadius: 14, padding: 2, borderWidth: 1, borderColor: colors.border, direction: 'ltr' },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.textPrimary },
  disabled: { opacity: 0.5 },
});
