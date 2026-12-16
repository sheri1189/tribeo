import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type EmptyStateProps = {
  icon: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'default' | 'error' | 'offline';
  testID?: string;
};

export function EmptyState({ icon, title, message, actionLabel, onAction, tone = 'default', testID }: EmptyStateProps) {
  const danger = tone === 'error';
  return (
    <View style={styles.wrap} testID={testID ?? 'empty-state'}>
      <View style={[styles.halo, danger && styles.haloDanger]}>
        <View style={[styles.circle, danger && styles.circleDanger]}>
          <Icon name={icon} size={36} color={danger ? 'danger' : 'primary'} />
        </View>
      </View>
      <Text variant="h2" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="bodySmall" color="textSecondary" align="center" style={styles.msg}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button leadingIcon="chevronRight" title={actionLabel} onPress={onAction} variant="secondary" size="md" fullWidth={false} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 40, paddingHorizontal: 24 },
  halo: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.primaryFaint, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  haloDanger: { backgroundColor: colors.dangerSoft },
  circle: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  circleDanger: { borderColor: colors.danger },
  msg: { maxWidth: 300 },
});
