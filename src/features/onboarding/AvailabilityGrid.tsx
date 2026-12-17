import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { FieldShell } from '@/components/ui/FieldShell';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptics } from '@/lib/haptics';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import { DAYS, SLOTS, toggleSlot, type Availability } from './model';

/** Day by time-of-day grid. */
export function AvailabilityGrid({ label, value, onChange }: { label: string; value: Availability; onChange: (v: Availability) => void }) {
  return (
    <FieldShell label={label} testID="availability">
      <View style={styles.row}>
        <View style={styles.day} />
        {SLOTS.map((s) => (
          <Text key={s} variant="caption" color="textMuted" align="center" style={styles.cellText} numberOfLines={1}>
            {t(`options.slot.${s}`)}
          </Text>
        ))}
      </View>
      {DAYS.map((d) => (
        <View key={d} style={styles.row}>
          <Text variant="caption" color="textSecondary" style={styles.day}>
            {t(`options.day.${d}`)}
          </Text>
          {SLOTS.map((s) => {
            const on = !!value[d]?.includes(s);
            return (
              <Pressable
                key={s}
                testID={`slot-${d}-${s}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${t(`options.day.${d}`)} ${t(`options.slot.${s}`)}`}
                onPress={() => {
                  haptics.select();
                  onChange(toggleSlot(value, d, s));
                }}
                style={[styles.cell, on && styles.on]}
              >
                {on ? <Icon name="check" size={16} color="primary" /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  day: { width: 40 },
  cellText: { flex: 1 },
  cell: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  on: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
});
