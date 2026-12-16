import React from 'react';
import { View } from 'react-native';
import type { ColorToken } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { Card } from './Card';
import { DonutChart } from './DonutChart';
import { Text } from './Text';

export function ChartCard({ title, subtitle, value, total, color }: { title: string; subtitle: string; value: number; total: number; color?: ColorToken }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <DonutChart value={value} total={total} label={title} color={color} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyStrong">{title}</Text>
          <Text variant="caption" color="textMuted">{subtitle}</Text>
        </View>
      </View>
    </Card>
  );
}
