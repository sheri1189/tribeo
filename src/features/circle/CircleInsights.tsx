import React from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { BarChart } from '@/components/ui/BarChart';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatTile } from '@/components/ui/StatTile';
import { Text } from '@/components/ui/Text';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type Insights = {
  week: { day: number; count: number; mine: boolean }[];
  members: { user_id: string; name: string; is_me: boolean; count: number }[];
  streak: number; mine: number; notes: number; rate: number;
};

export const useInsights = (circleId: string | undefined, day = 0) =>
  useQuery({
    enabled: !!circleId,
    queryKey: ['circle-insights', circleId, day],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_circle_insights', { p_circle: circleId! });
      if (error) throw new Error(error.message);
      return data as unknown as Insights;
    },
  });

/** Streak, totals, a seven-day chart and who has been showing up. */
export function CircleInsights({ circleId, day }: { circleId: string; day: number }) {
  const d = useInsights(circleId, day).data;
  if (!d) return null;
  const most = Math.max(1, ...d.members.map((m) => m.count));

  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title={t('insights.title')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        <StatTile icon="zap" accent="gold" value={String(d.streak)} label={t('insights.streak')} />
        <StatTile icon="checklist" accent="pink" value={String(d.mine)} label={t('insights.answers')} />
        <StatTile icon="heart" accent="coral" value={String(d.notes)} label={t('insights.notes')} />
        <StatTile icon="users" accent="mint" value={`${d.rate}%`} label={t('insights.rate')} />
      </View>
      {d.week.length ? (
        <Card>
          <Text variant="bodyStrong">{t('insights.week')}</Text>
          <Text variant="caption" color="textMuted">{t('insights.weekHint')}</Text>
          <BarChart max={d.members.length} bars={d.week.map((w) => ({ key: String(w.day), label: t('insights.dayShort', { n: w.day }), value: w.count, highlight: w.mine }))} />
        </Card>
      ) : null}
      <Card>
        <Text variant="bodyStrong">{t('insights.showingUp')}</Text>
        {d.members.map((m) => (
          <View key={m.user_id} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="bodySmall" color={m.is_me ? 'primary' : 'textSecondary'}>{m.name}</Text>
              <Text variant="bodySmall" color="textMuted" tabular>{m.count}</Text>
            </View>
            <ProgressBar progress={m.count / most} label={`${m.name}: ${m.count}`} />
          </View>
        ))}
      </Card>
    </View>
  );
}
