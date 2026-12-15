import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { Badge } from './Badge';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type TimelineState = 'done' | 'current' | 'locked';
export type TimelineItemProps = { title: string; subtitle?: string; icon: IconName; state: TimelineState; last?: boolean; badge?: string; testID?: string };

export function TimelineItem({ title, subtitle, icon, state, last, badge, testID }: TimelineItemProps) {
  const done = state === 'done';
  const cur = state === 'current';
  return (
    <View style={styles.row} testID={testID} accessibilityLabel={`${title}, ${state}`}>
      <View style={styles.rail}>
        <View style={[styles.dot, done && styles.dotDone, cur && styles.dotCur]}>
          <Icon name={state === 'locked' ? 'locked' : done ? 'check' : icon} size={18} color={done ? 'textOnPrimary' : cur ? 'primary' : 'textMuted'} />
        </View>
        {!last ? <View style={[styles.line, done && styles.lineDone]} /> : null}
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text variant="h3" color={state === 'locked' ? 'textMuted' : 'textPrimary'} style={styles.title}>
            {title}
          </Text>
          {badge ? <Badge label={badge} tone={cur ? 'primary' : 'muted'} /> : null}
        </View>
        {subtitle ? (
          <Text variant="bodySmall" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  rail: { alignItems: 'center', width: 40 },
  dot: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.buttonFrom, borderColor: colors.primary },
  dotCur: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  line: { flex: 1, width: 2, minHeight: 24, backgroundColor: colors.border, marginVertical: 4 },
  lineDone: { backgroundColor: colors.primary },
  body: { flex: 1, paddingBottom: 24, gap: 4, paddingTop: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1 },
});
