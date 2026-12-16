import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { colors, isDark } from '@/theme/colors';
import { fontFamily } from '@/theme/typography';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import type { TextInputRef } from '@/lib/refs';
import { haptics } from '@/lib/haptics';
import { FieldShell } from './FieldShell';
import { Icon } from './Icon';
import { Text } from './Text';

const LENGTH = 6;

export type OTPInputProps = {
  value: string;
  onChangeValue: (v: string) => void;
  /** Fired once when 6 digits are present (auto-submit). */
  onComplete?: (code: string) => void;
  error?: string;
  loading?: boolean;
  success?: boolean;
  onResend?: () => void;
  onChangeNumber?: () => void;
  resendSeconds?: number;
  testID?: string;
};

export function OTPInput({ value, onChangeValue, onComplete, error, loading, success, onResend, onChangeNumber, resendSeconds = 30, testID = 'otp' }: OTPInputProps) {
  const refs = useRef<(TextInputRef | null)[]>([]);
  const shake = useSharedValue(0);
  const reduce = useReducedMotion();
  const [focusIdx, setFocusIdx] = useState(0);
  const [left, setLeft] = useState(resendSeconds);
  const setters = useMemo(
    () => Array.from({ length: LENGTH }, (_, i) => (r: TextInputRef | null) => {
      refs.current[i] = r;
    }),
    [],
  );
  const digits = value.padEnd(LENGTH, ' ').split('');

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  useEffect(() => {
    if (error) {
      haptics.error();
      if (!reduce) shake.value = withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 80 }), withTiming(-6, { duration: 70 }), withTiming(0, { duration: 50 }));
    }
  }, [error, reduce, shake]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const apply = useCallback(
    (next: string) => {
      const clean = next.replace(/\D/g, '').slice(0, LENGTH);
      onChangeValue(clean);
      if (clean.length === LENGTH) onComplete?.(clean);
      return clean;
    },
    [onChangeValue, onComplete],
  );

  const onChangeAt = (i: number, txt: string) => {
    const incoming = txt.replace(/\D/g, '');
    if (!incoming) return;
    // Paste / SMS autofill: more than one digit => fill from this box forward.
    const merged = (value.slice(0, i) + incoming).slice(0, LENGTH);
    haptics.select();
    const clean = apply(merged);
    const nextIdx = Math.min(clean.length, LENGTH - 1);
    refs.current[nextIdx]?.focus();
  };

  const onKey = (i: number, key: string) => {
    if (key !== 'Backspace') return;
    if (value[i]) {
      apply(value.slice(0, i) + value.slice(i + 1));
    } else if (i > 0) {
      apply(value.slice(0, i - 1));
      refs.current[i - 1]?.focus();
    }
  };

  return (
    <FieldShell error={error} testID={testID}>
      <Animated.View style={[styles.row, shakeStyle]} testID={`${testID}-row`}>
        {digits.map((d, i) => {
          const filled = d.trim() !== '';
          const active = focusIdx === i;
          return (
            <TextInput
              key={i}
              ref={setters[i]}
              testID={`${testID}-${i}`}
              value={filled ? d : ''}
              onChangeText={(txt) => onChangeAt(i, txt)}
              onKeyPress={(e) => onKey(i, e.nativeEvent.key)}
              onFocus={() => setFocusIdx(i)}
              keyboardType="number-pad"
              maxLength={i === 0 ? LENGTH : 2}
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              importantForAutofill="yes"
              selectTextOnFocus
              editable={!loading && !success}
              selectionColor={colors.primary}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              accessibilityLabel={t('a11y.otpDigit', { n: i + 1, total: LENGTH })}
              style={[
                styles.box,
                filled && styles.boxFilled,
                active && styles.boxActive,
                !!error && styles.boxError,
                success && styles.boxSuccess,
              ]}
            />
          );
        })}
      </Animated.View>
      {success ? (
        <View style={styles.status}>
          <Icon name="success" color="success" size={18} />
          <Text variant="bodySmall" color="success">
            {t('otp.verified')}
          </Text>
        </View>
      ) : null}
      <View style={styles.links}>
        {onResend ? (
          left > 0 ? (
            <Text variant="bodySmall" color="textMuted" tabular testID={`${testID}-countdown`}>
              {t('otp.resendIn', { s: left })}
            </Text>
          ) : (
            <Pressable
              accessibilityRole="button"
              testID={`${testID}-resend`}
              hitSlop={10}
              onPress={() => {
                setLeft(resendSeconds);
                onResend();
              }}
            >
              <Text variant="bodySmall" color="primary">
                {t('otp.resend')}
              </Text>
            </Pressable>
          )
        ) : null}
        {onChangeNumber ? (
          <Pressable accessibilityRole="button" testID={`${testID}-change`} hitSlop={10} onPress={onChangeNumber}>
            <Text variant="bodySmall" color="primary">
              {t('otp.changeNumber')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, direction: 'ltr' },
  box: {
    flex: 1, height: 58, maxWidth: 56, textAlign: 'center', color: colors.textPrimary, fontSize: 22, fontFamily: fontFamily.headingBold,
    backgroundColor: colors.surfaceRaised, borderRadius: radius.input, borderWidth: 1, borderColor: colors.border,
  },
  boxFilled: { borderColor: colors.borderStrong },
  boxActive: { borderColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 3 },
  boxError: { borderColor: colors.danger },
  boxSuccess: { borderColor: colors.success },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, minHeight: 44 },
});
