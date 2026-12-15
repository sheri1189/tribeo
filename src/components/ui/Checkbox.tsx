import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { haptics } from '@/lib/haptics';
import { Icon } from './Icon';
import { Text } from './Text';

export type CheckboxProps = {
  checked: boolean;
  onChange: (v: boolean) => void;
  /** Plain label, or rich children (e.g. text with tappable links). */
  label?: string;
  children?: React.ReactNode;
  error?: string;
  disabled?: boolean;
  testID?: string;
};

export function Checkbox({ checked, onChange, label, children, error, disabled, testID = 'checkbox' }: CheckboxProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          testID={testID}
          accessibilityRole="checkbox"
          accessibilityState={{ checked, disabled: !!disabled }}
          accessibilityLabel={label}
          disabled={disabled}
          hitSlop={8}
          onPress={() => {
            haptics.select();
            onChange(!checked);
          }}
          style={styles.hit}
        >
          <View style={[styles.box, checked && styles.boxOn, !!error && !checked && styles.boxError]}>
            {checked ? <Icon name="check" size={16} color="textOnPrimary" strokeWidth={3} /> : null}
          </View>
        </Pressable>
        <View style={styles.label}>{children ?? <Text variant="bodySmall" color="textSecondary">{label}</Text>}</View>
      </View>
      {error ? (
        <View style={styles.err}>
          <Icon name="error" size={16} color="danger" />
          <Text variant="caption" color="danger">
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  hit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginStart: -10 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.buttonFrom, borderColor: colors.primary },
  boxError: { borderColor: colors.danger },
  label: { flex: 1, minHeight: 44, justifyContent: 'center' },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
