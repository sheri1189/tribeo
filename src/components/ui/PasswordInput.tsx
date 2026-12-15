import React, { forwardRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { TextInputRef } from '@/lib/refs';
import { t } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { Icon } from './Icon';
import { TextField, type TextFieldProps } from './TextField';

export type PasswordMode = 'login' | 'new';

export type PasswordInputProps = Omit<TextFieldProps, 'secureTextEntry' | 'icon' | 'trailing'> & { mode?: PasswordMode };

/**
 * Mandatory password pattern (Section 8.6-A). Convention used everywhere: `Eye` is shown while the password
 * is hidden ("tap to show"), `EyeOff` while visible ("tap to hide"). Only the `secureTextEntry` prop toggles,
 * so the input keeps focus and cursor position and does not remount.
 */
export const PasswordInput = forwardRef<TextInputRef, PasswordInputProps>(function PasswordInput({ mode = 'login', label, placeholder, ...rest }, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      ref={ref}
      label={label ?? t('forms.password.label')}
      placeholder={placeholder ?? t('forms.password.placeholder')}
      icon="password"
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      importantForAutofill="yes"
      textContentType={mode === 'new' ? 'newPassword' : 'password'}
      autoComplete={mode === 'new' ? 'new-password' : 'current-password'}
      trailing={
        <Pressable
          testID="password-toggle"
          accessibilityRole="button"
          accessibilityLabel={visible ? t('a11y.hidePassword') : t('a11y.showPassword')}
          accessibilityState={{ checked: visible }}
          hitSlop={8}
          onPress={() => {
            haptics.light();
            setVisible((v) => !v);
          }}
          style={styles.toggle}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={20} color="textSecondary" />
        </Pressable>
      }
      {...rest}
    />
  );
});

const styles = StyleSheet.create({ toggle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -10 } });
