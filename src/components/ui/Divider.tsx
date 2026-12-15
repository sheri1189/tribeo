import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { Text } from './Text';

export function Divider({ label }: { label?: string }) {
  if (!label) return <View style={styles.line} />;
  return (
    <View style={styles.row} accessibilityRole="none">
      <View style={[styles.line, styles.flex]} />
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <View style={[styles.line, styles.flex]} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { height: 1, backgroundColor: colors.border },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
