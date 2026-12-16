import React, { forwardRef, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, isDark } from '@/theme/colors';
import { fontFamily } from '@/theme/typography';
import { t, useLanguage } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { FieldFrame, FieldShell, type BaseFieldProps } from './FieldShell';
import { Icon } from './Icon';
import type { TextInputRef, ViewRef } from '@/lib/refs';
import { useScrollIntoView } from './ScreenContainer';

/** Contract shared by every FormField-compatible input. */
export type FieldComponentProps<V> = BaseFieldProps & {
  value: V;
  onChangeValue: (v: V) => void;
  onBlur?: () => void;
  inputRef?: (r: TextInputRef | null) => void;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
};

export type TextFieldProps = FieldComponentProps<string> &
  Omit<TextInputProps, 'value' | 'onChangeText' | 'placeholder' | 'onBlur' | 'editable' | 'onSubmitEditing' | 'returnKeyType'> & {
    clearable?: boolean;
    loading?: boolean;
    trailing?: React.ReactNode;
    /** Applied on blur, e.g. trim/lowercase for email. */
    normalize?: (v: string) => string;
  };

export const TextField = forwardRef<TextInputRef, TextFieldProps>(function TextField(
  {
    label, helper, error, success, disabled, readOnly, icon, placeholder, testID, value, onChangeValue, onBlur, inputRef,
    returnKeyType, onSubmitEditing, clearable, loading, trailing, normalize, multiline, ...rest
  },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef<ViewRef>(null);
  const { ensureVisible } = useScrollIntoView();
  const lang = useLanguage((s) => s.language);
  // TextInput blurs itself whenever its ref callback changes identity, so this one must never change.
  const latest = useRef({ inputRef, ref });
  useLayoutEffect(() => {
    latest.current = { inputRef, ref };
  });
  const setRefs = useCallback((r: TextInputRef | null) => {
    const { inputRef: given, ref: forwarded } = latest.current;
    given?.(r);
    if (typeof forwarded === 'function') forwarded(r);
    else if (forwarded) (forwarded as React.MutableRefObject<TextInputRef | null>).current = r;
  }, []);

  const showClear = clearable && !!value && focused && !disabled && !readOnly;
  const trailingNode = trailing ?? (loading ? <ActivityIndicator color={colors.primary} /> : showClear ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('a11y.clearField')}
      hitSlop={10}
      onPress={() => {
        haptics.light();
        onChangeValue('');
      }}
      style={styles.clear}
    >
      <Icon name="close" size={18} color="textMuted" />
    </Pressable>
  ) : undefined);

  return (
    <View ref={wrapRef}>
      <FieldShell label={label} helper={helper} error={error} testID={testID}>
        <FieldFrame icon={icon} focused={focused} error={!!error} success={success} disabled={disabled} trailing={trailingNode} multiline={multiline}>
          <TextInput
            ref={setRefs}
            testID={testID}
            value={value}
            onChangeText={onChangeValue}
            placeholder={placeholder}
            placeholderTextColor={colors.placeholder}
            editable={!disabled && !readOnly}
            multiline={multiline}
            returnKeyType={returnKeyType ?? (multiline ? undefined : 'done')}
            onSubmitEditing={onSubmitEditing}
            blurOnSubmit={!multiline}
            selectionColor={colors.primary}
            cursorColor={colors.primary}
            keyboardAppearance={isDark ? 'dark' : 'light'}
            accessibilityLabel={label}
            accessibilityHint={error ?? helper}
            maxFontSizeMultiplier={1.3}
            onFocus={() => {
              setFocused(true);
              ensureVisible(wrapRef.current);
            }}
            onBlur={() => {
              setFocused(false);
              if (normalize && value) {
                const n = normalize(value);
                if (n !== value) onChangeValue(n);
              }
              onBlur?.();
            }}
            style={[styles.input, { fontFamily: lang === 'ur' ? fontFamily.urdu : fontFamily.body }, multiline && styles.multiline]}
            {...rest}
          />
        </FieldFrame>
      </FieldShell>
    </View>
  );
});

const styles = StyleSheet.create({
  input: { color: colors.textPrimary, fontSize: 16, paddingVertical: 0, minHeight: 24, textAlign: 'auto' },
  multiline: { paddingVertical: 14, textAlignVertical: 'top' },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
