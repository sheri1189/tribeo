import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Localization from 'expo-localization';
import { colors, isDark } from '@/theme/colors';
import { fontFamily } from '@/theme/typography';
import { radius, sizes } from '@/theme/spacing';
import { t } from '@/i18n';
import { COUNTRIES, DEFAULT_COUNTRY, findCountry, flagEmoji } from '@/lib/countries';
import { emptyPhone, formatNational, isValidPhone, type PhoneValue } from '@/lib/phone';
import { haptics } from '@/lib/haptics';
import { BottomSheet } from './BottomSheet';
import { EmptyState } from './EmptyState';
import { FieldFrame, FieldShell } from './FieldShell';
import { Icon } from './Icon';
import { SearchField } from './SearchField';
import { Text } from './Text';
import type { FieldComponentProps } from './TextField';
import type { CountryCode } from 'libphonenumber-js/max';

export function deviceCountry(): CountryCode {
  const region = Localization.getLocales()[0]?.regionCode as CountryCode | null | undefined;
  return region && COUNTRIES.some((c) => c.iso === region) ? region : DEFAULT_COUNTRY;
}

export const initialPhone = (): PhoneValue => emptyPhone(deviceCountry());

export type { PhoneValue };
export type PhoneInputProps = FieldComponentProps<PhoneValue>;

/** Country chip (flag + dial code, searchable sheet), numeric keyboard, live format + libphonenumber validation. */
export function PhoneInput({
  label, helper, error, success, disabled, placeholder, testID = 'phone-input', value, onChangeValue, onBlur, inputRef, returnKeyType, onSubmitEditing,
}: PhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [q, setQ] = useState('');
  const country = findCountry(value.country);
  const list = useMemo(() => {
    const s = q.toLowerCase();
    return s ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(s) || c.dial.includes(s.replace('+', ''))) : COUNTRIES;
  }, [q]);
  const valid = value.national.length > 4 && isValidPhone(value);

  return (
    <>
      <FieldShell label={label ?? t('forms.phone.label')} helper={helper ?? t('forms.phone.helper')} error={error} testID={testID}>
        <FieldFrame
          focused={focused}
          error={!!error}
          success={success ?? valid}
          disabled={disabled}
          leading={
            <Pressable
              testID="country-chip"
              accessibilityRole="button"
              accessibilityLabel={`${t('a11y.selectCountry')}: ${country.name} +${country.dial}`}
              onPress={() => {
                haptics.light();
                setOpen(true);
              }}
              style={styles.chip}
            >
              <Text variant="body">{flagEmoji(country.iso)}</Text>
              <Text variant="bodySmall" color="textSecondary" tabular>
                +{country.dial}
              </Text>
              <Icon name="chevronDown" size={16} color="textMuted" />
            </Pressable>
          }
        >
          <TextInput
            ref={inputRef}
            testID={testID}
            value={value.national}
            onChangeText={(txt) => onChangeValue({ ...value, national: formatNational({ country: value.country, national: txt }) })}
            placeholder={placeholder ?? t('forms.phone.placeholder')}
            placeholderTextColor={colors.placeholder}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            editable={!disabled}
            returnKeyType={returnKeyType}
            onSubmitEditing={onSubmitEditing}
            selectionColor={colors.primary}
            keyboardAppearance={isDark ? 'dark' : 'light'}
            accessibilityLabel={label ?? t('forms.phone.label')}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              onBlur?.();
            }}
            style={styles.input}
          />
        </FieldFrame>
      </FieldShell>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('a11y.selectCountry')} maxHeight={0.8}>
        <SearchField placeholder={t('common.search')} onSearch={setQ} />
        <FlatList
          style={styles.list}
          data={list}
          keyExtractor={(c) => c.iso}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="search" title={t('common.noMatches')} />}
          renderItem={({ item }) => (
            <Pressable
              testID={`country-${item.iso}`}
              accessibilityRole="button"
              onPress={() => {
                haptics.select();
                onChangeValue({ country: item.iso, national: '' });
                setOpen(false);
              }}
              style={({ pressed }) => [styles.row, (pressed || item.iso === value.country) && styles.rowActive]}
            >
              <Text variant="body">{flagEmoji(item.iso)}</Text>
              <View style={styles.rowText}>
                <Text variant="body">{item.name}</Text>
              </View>
              <Text variant="bodySmall" color="textMuted" tabular>
                +{item.dial}
              </Text>
              {item.iso === value.country ? <Icon name="check" size={20} color="primary" /> : null}
            </Pressable>
          )}
        />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingEnd: 8, borderEndWidth: 1, borderEndColor: colors.border },
  input: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.body, paddingVertical: 0, minHeight: 24 },
  list: { marginTop: 8, maxHeight: 420 },
  row: { minHeight: sizes.buttonMd, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: radius.input },
  rowActive: { backgroundColor: colors.surfaceHigh },
  rowText: { flex: 1 },
});
