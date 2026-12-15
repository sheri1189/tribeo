import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, type ColorToken } from '@/theme/colors';
import { t } from '@/i18n';
import { evaluatePassword } from '@/lib/password';
import { Icon } from './Icon';
import { Text } from './Text';

const SEGMENT_COLORS: ColorToken[] = ['danger', 'warning', 'warning', 'success'];

/** Live requirements checklist + 4-segment strength meter (Section 8.6-A). */
export function PasswordStrength({ password }: { password: string }) {
  const c = evaluatePassword(password);
  const rows: { ok: boolean; label: string }[] = [
    { ok: c.length, label: t('password.reqLength') },
    { ok: c.letter, label: t('password.reqLetter') },
    { ok: c.number, label: t('password.reqNumber') },
  ];
  const active: ColorToken = c.score === 0 ? 'border' : SEGMENT_COLORS[c.score - 1];
  return (
    <View style={styles.wrap} testID="password-strength">
      <View style={styles.meter} accessibilityLabel={`${t('forms.password.label')}: ${t(`password.strength.${c.label}`)}`}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} testID={`strength-seg-${i}`} style={[styles.seg, { backgroundColor: i <= c.score ? colors[active] : colors.border }]} />
        ))}
        {password ? (
          <Text variant="caption" color={active} style={styles.label}>
            {t(`password.strength.${c.label}`)}
          </Text>
        ) : null}
      </View>
      {rows.map((r) => (
        <View key={r.label} style={styles.row} testID={r.ok ? 'req-met' : 'req-unmet'}>
          <Icon name={r.ok ? 'success' : 'circle'} size={16} color={r.ok ? 'success' : 'textMuted'} />
          <Text variant="caption" color={r.ok ? 'success' : 'textMuted'}>
            {r.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  label: { marginStart: 6, minWidth: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
