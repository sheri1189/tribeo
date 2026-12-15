import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, gradients, type ColorToken } from '@/theme/colors';
import { radius, sizes, fill } from '@/theme/spacing';
import { haptics } from '@/lib/haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'lg' | 'md' | 'sm';

export type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  fullWidth?: boolean;
  haptic?: 'light' | 'medium' | 'none';
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
};

const HEIGHT: Record<ButtonSize, number> = { lg: sizes.buttonLg, md: sizes.buttonMd, sm: sizes.buttonSm };

export function Button({
  title, onPress, variant = 'primary', size = 'lg', loading, disabled, leadingIcon, trailingIcon,
  fullWidth = true, haptic = 'light', style, testID, accessibilityLabel,
}: ButtonProps) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const inactive = disabled || loading;
  const textColor: ColorToken =
    variant === 'primary' || variant === 'danger' ? 'textOnPrimary' : variant === 'secondary' ? 'primary' : 'primary';

  const content = (
    <View style={styles.row}>
      {leadingIcon ? <Icon name={leadingIcon} color={textColor} size={size === 'sm' ? 16 : 20} /> : null}
      <Text variant="button" color={textColor} style={size === 'sm' ? styles.small : undefined} numberOfLines={1}>
        {title}
      </Text>
      {trailingIcon ? <Icon name={trailingIcon} color={textColor} size={size === 'sm' ? 16 : 20} /> : null}
    </View>
  );

  const body = (
    <View style={[styles.inner, { height: HEIGHT[size] }]}>
      <View style={loading ? styles.hidden : undefined}>{content}</View>
      {loading ? (
        <View style={styles.spinner} testID="button-spinner">
          <ActivityIndicator color={colors[textColor]} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Animated.View style={[anim, fullWidth ? styles.full : styles.auto, disabled && styles.disabled, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: !!inactive, busy: !!loading }}
        disabled={inactive}
        onPressIn={() => (scale.value = withSpring(0.98, { damping: 18, stiffness: 300 }))}
        onPressOut={() => (scale.value = withSpring(1, { damping: 18, stiffness: 300 }))}
        onPress={() => {
          if (haptic === 'light') haptics.light();
          else if (haptic === 'medium') haptics.medium();
          onPress?.();
        }}
        style={({ pressed }) => [
          styles.base,
          variant === 'secondary' && styles.secondary,
          variant === 'danger' && styles.danger,
          pressed && variant === 'secondary' && styles.secondaryPressed,
          pressed && variant === 'danger' && styles.dangerPressed,
        ]}
      >
        {({ pressed }) =>
          variant === 'primary' ? (
            <LinearGradient
              colors={pressed ? [colors.primaryPressed, colors.buttonTo] : gradients.brand}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.fill}
            >
              {body}
            </LinearGradient>
          ) : (
            body
          )
        }
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: 'stretch' },
  auto: { alignSelf: 'flex-start' },
  base: { borderRadius: radius.button, overflow: 'hidden' },
  fill: { alignSelf: 'stretch' },
  inner: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, minWidth: 64 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hidden: { opacity: 0 },
  spinner: { ...fill, alignItems: 'center', justifyContent: 'center' },
  small: { fontSize: 14 },
  secondary: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  secondaryPressed: { backgroundColor: colors.surfaceHigh },
  danger: { backgroundColor: colors.danger },
  dangerPressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
