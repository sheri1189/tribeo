import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { t } from '@/i18n';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { SearchField } from './SearchField';
import { Text } from './Text';
import { TextField } from './TextField';
import { FieldShell } from './FieldShell';

export type ChipOption = { value: string; label: string };
export type ChipGroupProps = {
  options: ChipOption[];
  value: string[];
  onChangeValue: (v: string[]) => void;
  min?: number;
  max?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowCustom?: boolean;
  customPlaceholder?: string;
  label?: string;
  error?: string;
  testID?: string;
};

/** Multi-select chips with counter ("7 of 12 selected"), search filter, and "Add your own" (Section 8.6-H). */
export function ChipGroup({
  options, value, onChangeValue, max = 12, searchable, searchPlaceholder, allowCustom, customPlaceholder, label, error, testID = 'chip-group',
}: ChipGroupProps) {
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState('');
  const customSelected = value.filter((v) => !options.some((o) => o.value === v));
  const visible = useMemo(() => {
    const s = q.toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s)) : options;
  }, [options, q]);

  const toggle = (v: string) => {
    if (value.includes(v)) onChangeValue(value.filter((x) => x !== v));
    else if (value.length < max) onChangeValue([...value, v]);
  };
  const addCustom = () => {
    const v = custom.trim().slice(0, 30);
    if (v && !value.includes(v) && value.length < max) onChangeValue([...value, v]);
    setCustom('');
  };

  return (
    <FieldShell label={label} error={error} testID={testID}>
      {searchable ? <SearchField placeholder={searchPlaceholder ?? t('forms.interestSearch.placeholder')} onSearch={setQ} /> : null}
      <Text variant="caption" color={value.length >= max ? 'warning' : 'textMuted'} testID={`${testID}-counter`}>
        {t('common.selected', { count: value.length, max })}
      </Text>
      <View style={styles.wrap}>
        {visible.map((o) => (
          <Chip key={o.value} label={o.label} selected={value.includes(o.value)} onPress={() => toggle(o.value)} disabled={!value.includes(o.value) && value.length >= max} />
        ))}
        {customSelected.map((c) => (
          <Chip key={c} label={c} selected onPress={() => toggle(c)} />
        ))}
      </View>
      {allowCustom ? (
        <View style={styles.custom}>
          <View style={styles.customInput}>
            <TextField
              icon="plus"
              value={custom}
              onChangeValue={setCustom}
              placeholder={customPlaceholder ?? t('forms.interestFree.placeholder')}
              returnKeyType="done"
              onSubmitEditing={addCustom}
              testID={`${testID}-custom`}
            />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.confirm')} onPress={addCustom} style={styles.add}>
            <Icon name="check" size={22} color="primary" />
          </Pressable>
        </View>
      ) : null}
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  custom: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  customInput: { flex: 1 },
  add: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
