import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip } from '@/components/ui/Chip';
import { FieldShell } from '@/components/ui/FieldShell';
import { toggle } from './model';

/** Labelled multi-select chips for short fixed lists. */
export function ChipSelect({ label, options, value, onChange, error, testID }: {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (v: string[]) => void;
  error?: string;
  testID?: string;
}) {
  return (
    <FieldShell label={label} error={error} testID={testID}>
      <View style={styles.wrap}>
        {options.map((o) => (
          <Chip key={o.value} testID={`${testID}-${o.value}`} label={o.label} selected={value.includes(o.value)} onPress={() => onChange(toggle(value, o.value))} />
        ))}
      </View>
    </FieldShell>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
