import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { format, subYears, differenceInYears, parseISO, isValid } from 'date-fns';
import { colors, isDark } from '@/theme/colors';
import { t } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { FieldFrame, FieldShell } from './FieldShell';
import { Icon } from './Icon';
import { Text } from './Text';
import type { FieldComponentProps } from './TextField';
import { MIN_AGE } from '@/lib/constants';

export const maxDobDate = (now: Date = new Date()): Date => subYears(now, MIN_AGE);
export function ageFromDob(iso: string, now: Date = new Date()): number | null {
  const d = parseISO(iso);
  return isValid(d) ? differenceInYears(now, d) : null;
}
export const toIsoDate = (d: Date): string => format(d, 'yyyy-MM-dd');

export type DatePickerFieldProps = FieldComponentProps<string>;

/** Value is an ISO `YYYY-MM-DD` string (or ''). Typing is never possible, so invalid dates can't be entered. */
export function DatePickerField({
  label, helper, error, success, disabled, placeholder, testID = 'dob-field', value, onChangeValue, onBlur,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const max = maxDobDate();
  const current = value && isValid(parseISO(value)) ? parseISO(value) : subYears(new Date(), 25);
  const [draft, setDraft] = useState<Date>(current);

  const show = () => {
    haptics.light();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        maximumDate: max,
        mode: 'date',
        onChange: (e: DateTimePickerEvent, d?: Date) => {
          if (e.type === 'set' && d) onChangeValue(toIsoDate(d));
          onBlur?.();
        },
      });
    } else {
      setDraft(current);
      setOpen(true);
    }
  };

  const display = value && isValid(parseISO(value)) ? format(parseISO(value), 'MM / dd / yyyy') : undefined;

  if (Platform.OS === 'web') {
    return (
      <FieldShell label={label ?? t('forms.dob.label')} helper={helper ?? t('forms.dob.helper')} error={error} testID={testID}>
        <FieldFrame icon="birthday" error={!!error} success={success} disabled={disabled}>
          {React.createElement('input', {
            type: 'date', value, max: toIsoDate(max), 'aria-label': label ?? t('forms.dob.label'),
            onChange: (e: { target: { value: string } }) => onChangeValue(e.target.value),
            onBlur, style: { background: 'transparent', border: 'none', color: 'inherit', fontSize: 16, width: '100%' },
          })}
        </FieldFrame>
      </FieldShell>
    );
  }

  return (
    <>
      <FieldShell label={label ?? t('forms.dob.label')} helper={helper ?? t('forms.dob.helper')} error={error} testID={testID}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${label ?? t('forms.dob.label')} ${display ?? placeholder ?? t('forms.dob.placeholder')}`}
          disabled={disabled}
          onPress={show}
        >
          <FieldFrame icon="birthday" focused={open} error={!!error} success={success} disabled={disabled} trailing={<Icon name="chevronDown" size={20} color="textMuted" />}>
            <Text variant="body" color={display ? 'textPrimary' : 'placeholder'}>
              {display ?? placeholder ?? t('forms.dob.placeholder')}
            </Text>
          </FieldFrame>
        </Pressable>
      </FieldShell>
      <BottomSheet
        visible={open}
        onClose={() => {
          setOpen(false);
          onBlur?.();
        }}
        title={label ?? t('forms.dob.label')}
      >
        <View style={styles.picker}>
          <DateTimePicker
            value={draft}
            mode="date"
            display="spinner"
            maximumDate={max}
            themeVariant={isDark ? 'dark' : 'light'}
            textColor={colors.textPrimary}
            onChange={(_e, d) => d && setDraft(d)}
          />
        </View>
        <Button leadingIcon="check"
          title={t('common.done')}
          onPress={() => {
            onChangeValue(toIsoDate(draft));
            setOpen(false);
            onBlur?.();
          }}
        />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({ picker: { alignItems: 'center', marginBottom: 12 } });
