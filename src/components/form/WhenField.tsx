import React, { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { format, isValid, parse } from 'date-fns';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { FieldFrame, FieldShell } from '@/components/ui/FieldShell';
import { Text } from '@/components/ui/Text';
import { colors, isDark } from '@/theme/colors';
import { t } from '@/i18n';

/** Date ("yyyy-MM-dd") or time ("HH:mm") picked with the native control; shown US style. */
export function WhenField({ mode, label, value, onChangeValue, error, placeholder, testID }: {
  mode: 'date' | 'time';
  label: string;
  value: string;
  onChangeValue: (v: string) => void;
  error?: string;
  placeholder?: string;
  testID?: string;
}) {
  const pattern = mode === 'date' ? 'yyyy-MM-dd' : 'HH:mm';
  const parsed = value ? parse(value, pattern, new Date()) : null;
  const current = parsed && isValid(parsed) ? parsed : new Date();
  const shown = parsed && isValid(parsed) ? format(parsed, mode === 'date' ? 'MM/dd/yyyy' : 'h:mm a') : null;
  const [draft, setDraft] = useState<Date | null>(null);
  const minimumDate = mode === 'date' ? new Date() : undefined;

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: current, mode, minimumDate, is24Hour: false, onChange: (e, d) => e.type === 'set' && d && onChangeValue(format(d, pattern)) });
    } else setDraft(current);
  };

  return (
    <>
      <FieldShell label={label} error={error} testID={testID}>
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label} ${shown ?? ''}`} onPress={open}>
          <FieldFrame icon={mode === 'date' ? 'calendar' : 'time'} error={!!error}>
            <Text variant="body" color={shown ? 'textPrimary' : 'placeholder'}>
              {shown ?? placeholder}
            </Text>
          </FieldFrame>
        </Pressable>
      </FieldShell>
      <BottomSheet visible={!!draft} onClose={() => setDraft(null)} title={label}>
        <View style={{ alignItems: 'center' }}>
          <DateTimePicker value={draft ?? current} mode={mode} display="spinner" minimumDate={minimumDate} themeVariant={isDark ? 'dark' : 'light'} textColor={colors.textPrimary} onChange={(_e, d) => d && setDraft(d)} />
        </View>
        <Button title={t('common.done')} leadingIcon="check" onPress={() => {
          if (draft) onChangeValue(format(draft, pattern));
          setDraft(null);
        }} />
      </BottomSheet>
    </>
  );
}
