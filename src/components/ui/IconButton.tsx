import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, type ColorToken } from '@/theme/colors';
import { haptics } from '@/lib/haptics';
import { Icon, type IconName } from './Icon';

export type IconButtonProps = {
  icon: IconName;
  /** Required: icon-only buttons must be labelled for screen readers (Section 8.4). */
  label: string;
  onPress?: () => void;
  color?: ColorToken;
  size?: number;
  filled?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function IconButton({ icon, label, onPress, color = 'textSecondary', size = 22, filled, disabled, style, testID }: IconButtonProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        haptics.light();
        onPress?.();
      }}
      style={({ pressed }) => [styles.btn, filled && styles.filled, pressed && styles.pressed, disabled && styles.disabled, style]}
    >
      <Icon name={icon} color={color} size={size} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  filled: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  pressed: { backgroundColor: colors.surfaceHigh },
  disabled: { opacity: 0.5 },
});
