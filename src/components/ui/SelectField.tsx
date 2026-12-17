import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';
import { t } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { BottomSheet } from './BottomSheet';
import { EmptyState } from './EmptyState';
import { FieldFrame, FieldShell } from './FieldShell';
import { Icon } from './Icon';
import { SearchField } from './SearchField';
import { Text } from './Text';
import type { FieldComponentProps } from './TextField';

export type SelectOption = { value: string; label: string; hint?: string };
export type SelectFieldProps = FieldComponentProps<string> & { options: SelectOption[]; searchPlaceholder?: string; sheetTitle?: string; searchable?: boolean };

/** Opens a bottom sheet with search + checkmark list (Section 8.6-G). */
export function SelectField({
  label, helper, error, success, disabled, readOnly, icon = 'city', placeholder, testID = 'select-field', value, onChangeValue, onBlur,
  options, searchPlaceholder, sheetTitle, searchable = true,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s)) : options;
  }, [options, q]);

  const close = () => {
    setOpen(false);
    setQ('');
    onBlur?.();
  };

  return (
    <>
      <FieldShell label={label} helper={helper} error={error} testID={testID}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${label ?? ''} ${selected?.label ?? placeholder ?? ''}`.trim()}
          accessibilityState={{ disabled: !!disabled, expanded: open }}
          disabled={disabled || readOnly}
          onPress={() => {
            haptics.light();
            setOpen(true);
          }}
        >
          <FieldFrame icon={icon} focused={open} error={!!error} success={success} disabled={disabled} trailing={<Icon name="chevronDown" size={20} color="textMuted" />}>
            <Text variant="body" color={selected ? 'textPrimary' : 'placeholder'} numberOfLines={1}>
              {selected?.label ?? placeholder}
            </Text>
          </FieldFrame>
        </Pressable>
      </FieldShell>
      <BottomSheet visible={open} onClose={close} title={sheetTitle ?? label} maxHeight={0.8}>
        {searchable ? <SearchField placeholder={searchPlaceholder ?? t('common.search')} onSearch={setQ} /> : null}
        <FlatList
          style={styles.list}
          data={filtered}
          keyExtractor={(o) => o.value}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="search" title={t('common.noMatches')} />}
          renderItem={({ item }) => {
            const on = item.value === value;
            return (
              <Pressable
                testID={`option-${item.value}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptics.select();
                  onChangeValue(item.value);
                  close();
                }}
                style={({ pressed }) => [styles.row, (pressed || on) && styles.rowActive]}
              >
                <View style={styles.rowText}>
                  <Text variant="body" color={on ? 'primary' : 'textPrimary'}>
                    {item.label}
                  </Text>
                  {item.hint ? (
                    <Text variant="caption" color="textMuted">
                      {item.hint}
                    </Text>
                  ) : null}
                </View>
                {on ? <Icon name="check" color="primary" size={20} /> : null}
              </Pressable>
            );
          }}
        />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: 8, maxHeight: 420 },
  row: { minHeight: sizes.buttonMd, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderRadius: radius.input, gap: 10 },
  rowActive: { backgroundColor: colors.surfaceHigh },
  rowText: { flex: 1 },
});
