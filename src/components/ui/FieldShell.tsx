import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useScrollIntoView } from './ScreenContainer';
import type { ViewRef } from '@/lib/refs';

export type BaseFieldProps = {
  label?: string;
  helper?: string;
  error?: string;
  success?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  icon?: IconName;
  placeholder?: string;
  testID?: string;
};

/** Label above + helper/error below. Placeholder is never used as the label (Section 8.5). */
export function FieldShell({
  label, helper, error, children, nativeID, testID,
}: Pick<BaseFieldProps, 'label' | 'helper' | 'error' | 'testID'> & { children: React.ReactNode; nativeID?: string }) {
  const ref = useRef<ViewRef>(null);
  const { registerError } = useScrollIntoView();
  const hasError = !!error;
  useEffect(() => (hasError && ref.current ? registerError(ref.current) : undefined), [hasError, registerError]);
  return (
    <View ref={ref} collapsable={false} style={styles.shell} testID={testID ? `${testID}-shell` : undefined}>
      {label ? (
        <Text variant="label" color="textSecondary" nativeID={nativeID}>
          {label}
        </Text>
      ) : null}
      {children}
      {error ? (
        <View style={styles.msgRow} accessibilityRole="alert" testID={testID ? `${testID}-error` : 'field-error'}>
          <Icon name="error" size={16} color="danger" />
          <Text variant="caption" color="danger" style={styles.msg}>
            {error}
          </Text>
        </View>
      ) : helper ? (
        <Text variant="caption" color="textMuted">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

export type FieldFrameProps = {
  icon?: IconName;
  focused?: boolean;
  error?: boolean;
  success?: boolean;
  disabled?: boolean;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  children: React.ReactNode;
  height?: number;
  multiline?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The 56px / radius-14 / surfaceRaised input container with focus glow and state borders. */
export function FieldFrame({ icon, focused, error, success, disabled, leading, trailing, children, height = sizes.inputHeight, multiline, style }: FieldFrameProps) {
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  return (
    // collapsable={false} must stay: without it, a style that appears on focus or error (elevation, shadow,
    // opacity) makes Android re-parent the TextInput, which drops focus to the next field mid-typing.
    <View
      collapsable={false}
      style={[
        styles.frame,
        multiline ? { minHeight: height } : { height },
        { borderColor },
        focused && !error && styles.glow,
        disabled && styles.disabled,
        style,
      ]}
    >
      {leading ?? (icon ? <Icon name={icon} size={20} color={error ? 'danger' : focused ? 'primary' : 'textMuted'} style={styles.icon} /> : null)}
      <View style={styles.inputWrap}>{children}</View>
      {trailing}
      {success && !error && !trailing ? <Icon name="success" size={20} color="success" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { gap: 6 },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  msg: { flex: 1 },
  frame: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, backgroundColor: colors.surfaceRaised,
    borderRadius: radius.input, borderWidth: 1,
  },
  glow: { shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  disabled: { opacity: 0.5 },
  icon: { marginEnd: 0 },
  inputWrap: { flex: 1, justifyContent: 'center' },
});
