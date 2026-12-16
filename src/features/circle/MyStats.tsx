import React from 'react';
import { View } from 'react-native';
import { ChartCard } from '@/components/ui/ChartCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatTile } from '@/components/ui/StatTile';
import { useMyCircles } from '@/features/pool/usePool';
import { useInsights } from './CircleInsights';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** The viewer's own participation, shown on the profile tab. */
export function MyStats() {
  const circle = useMyCircles().data?.find((c) => ['active', 'paused'].includes(c.my_status));
  const d = useInsights(circle?.id).data;
  if (!d) return null;
  const answeredRecently = d.week.filter((w) => w.mine).length;
  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title={t('insights.mine')} />
      {d.week.length ? <ChartCard title={t('insights.consistency')} subtitle={t('insights.consistencyHint')} value={answeredRecently} total={d.week.length} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        <StatTile icon="zap" accent="gold" value={String(d.streak)} label={t('insights.streak')} />
        <StatTile icon="heart" accent="coral" value={String(d.notes)} label={t('insights.notes')} />
      </View>
    </View>
  );
}
