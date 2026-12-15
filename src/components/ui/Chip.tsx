import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { haptics } from '@/lib/haptics';
import { Icon } from './Icon';
import { Text } from './Text';

export type ChipProps = { label: string; selected?: boolean; onPress?: () => void; disabled?: boolean; tone?: 'default' | 'soft'; testID?: string };

export function Chip({ label, selected, onPress, disabled, tone = 'default', testID }: ChipProps) {
  return (
    <Pressable
      testID={testID ?? `chip-${label}`}
      accessibilityRole={onPress ? 'checkbox' : 'text'}
      accessibilityState={{ checked: !!selected, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled || !onPress}
      onPress={() => {
        haptics.select();
        onPress?.();
      }}
      style={({ pressed }) => [styles.chip, tone === 'soft' && styles.soft, selected && styles.selected, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {selected ? <Icon name="check" size={14} color="primary" /> : null}
      <Text variant="bodySmall" color={selected ? 'petal' : tone === 'soft' ? 'petal' : 'textSecondary'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.chip,
    backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border,
  },
  soft: { backgroundColor: colors.primaryFaint, borderColor: colors.primarySoft },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  pressed: { backgroundColor: colors.surfaceHigh },
  disabled: { opacity: 0.5 },
});
