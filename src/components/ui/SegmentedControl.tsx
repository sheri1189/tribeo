import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { haptics } from '@/lib/haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type Segment<V extends string> = { value: V; label: string; icon?: IconName };
export type SegmentedControlProps<V extends string> = { segments: Segment<V>[]; value: V; onChange: (v: V) => void; testID?: string };

export function SegmentedControl<V extends string>({ segments, value, onChange, testID = 'segmented' }: SegmentedControlProps<V>) {
  return (
    <View style={styles.wrap} accessibilityRole="tablist" testID={testID}>
      {segments.map((s) => {
        const on = s.value === value;
        return (
          <Pressable
            key={s.value}
            testID={`${testID}-${s.value}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptics.select();
              onChange(s.value);
            }}
            style={[styles.seg, on && styles.on]}
          >
            {s.icon ? <Icon name={s.icon} size={16} color={on ? 'textOnPrimary' : 'textSecondary'} /> : null}
            <Text variant="bodySmall" color={on ? 'textOnPrimary' : 'textSecondary'} style={on ? styles.bold : undefined}>
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 4, gap: 4 },
  seg: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  on: { backgroundColor: colors.buttonFrom },
  bold: { fontWeight: '700' },
});
