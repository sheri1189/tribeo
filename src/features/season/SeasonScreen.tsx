import React from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChartCard } from '@/components/ui/ChartCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { TimelineItem } from '@/components/ui/TimelineItem';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { useMyCircles } from '@/features/pool/usePool';
import { useSeason, useSeasonActions } from './api';
import { GraduationCard } from '@/features/memory/GraduationCard';
import { useEntitlements } from '@/features/payments/api';
import i18n, { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

export function SeasonScreen() {
  const router = useRouter();
  const circles = useMyCircles();
  const circle = circles.data?.find((c) => ['active', 'paused'].includes(c.my_status) && ['online_phase', 'season', 'permanent'].includes(c.status));
  const q = useSeason(circle?.id);
  const { voteSeason } = useSeasonActions();
  const s = q.data;
  const ent = useEntitlements(circle?.id).data;
  const locked = !!ent && ent.pass_required && !ent.season_pass;
  const { extraSeason } = useSeasonActions();
  const next = s?.weeks.find((w) => w.status !== 'completed');
  const vote = (yes: boolean) => voteSeason.mutate({ circleId: circle!.id, yes }, { onError: () => toast.error(t('common.genericError')) });

  return (
    <ScreenContainer refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="screen-season">
      <Text variant="h1" accessibilityRole="header" style={{ marginBottom: spacing.lg }}>{t('season.title')}</Text>
      {!circle && !circles.isLoading ? (
        <EmptyState icon="circle" title={t('state.noCircleTitle')} message={t('state.noCircleBody')} />
      ) : (
        <StateView loading={q.isLoading || circles.isLoading} error={q.error} onRetry={() => void q.refetch()}>
          {s && (s.status === 'none' || s.status === 'voting') ? (
            s.eligible ? (
              <Card glow>
                <View style={{ gap: spacing.md }}>
                  <Text variant="h3">{t('season.voteTitle')}</Text>
                  <Text variant="body" color="textSecondary">{t('season.voteBody')}</Text>
                  <ChartCard title={t('season.votes', { yes: s.yes, needed: s.needed })} subtitle={t('insights.voteHint')} value={s.yes} total={s.needed} color="gold" />
                  <Button title={t(s.my_vote === true ? 'season.votedYes' : 'season.voteYes')} leadingIcon="thumbsUp" onPress={() => vote(true)} disabled={s.my_vote === true} loading={voteSeason.isPending} testID="btn-vote-yes" />
                  <Button leadingIcon="close" title={t(s.my_vote === false ? 'season.votedNo' : 'season.voteNo')} variant="ghost" onPress={() => vote(false)} disabled={s.my_vote === false} testID="btn-vote-no" />
                </View>
              </Card>
            ) : (
              <EmptyState icon="locked" title={t('season.lockedTitle')} message={t('season.lockedBody')} />
            )
          ) : null}
          {s && (s.status === 'active' || s.status === 'completed') ? (
            <View>
              {s.status === 'completed' ? <Banner tone="success" message={t('season.completed')} /> : null}
              {s.status === 'active' && locked ? (
                <Card glow>
                  <View style={{ gap: spacing.md }}>
                    <Text variant="h3">{t('pay.lockedTitle')}</Text>
                    <Text variant="body" color="textSecondary">{t('pay.lockedBody')}</Text>
                    <Button title={t('pay.seePass')} leadingIcon="crown" onPress={() => router.push('/paywall')} testID="btn-paywall" />
                  </View>
                </Card>
              ) : null}
              {s.status === 'completed' ? (
                <Button title={t('pay.extraSeason')} variant="secondary" leadingIcon="repeat" testID="btn-extra-season"
                  onPress={() => (ent?.plus ? extraSeason.mutate(circle!.id, { onError: () => toast.error(t('common.genericError')) }) : router.push('/paywall'))} />
              ) : null}
              {s.weeks.length === 0 ? <Banner tone="info" message={t('season.planning')} /> : null}
              {s.weeks.length ? <ChartCard title={t('insights.season')} subtitle={t('insights.seasonHint')} value={s.weeks.filter((w) => w.status === 'completed').length} total={s.weeks.length} color="success" /> : null}
              {s.weeks.map((w, i) => (
                <Pressable key={w.id} accessibilityRole="button" onPress={() => router.push(locked ? '/paywall' : { pathname: '/meetup/[id]', params: { id: w.id } })} testID={`week-${w.week}`}>
                  <TimelineItem
                    title={t('season.week', { n: w.week, theme: w.theme })}
                    subtitle={w.status === 'voting' ? t('season.needsVote') : `${w.cafe_name ?? ''} · ${w.scheduled_at ? new Date(w.scheduled_at).toLocaleString(i18n.language) : ''}`}
                    icon="cafe"
                    state={w.status === 'completed' ? 'done' : w.id === next?.id ? 'current' : 'locked'}
                    last={i === s.weeks.length - 1}
                  />
                </Pressable>
              ))}
            </View>
          ) : null}
          {circle ? <GraduationCard circleId={circle.id} /> : null}
          <Card>
            <ListItem icon="memoryBook" title={t('memory.title')} chevron onPress={() => router.push('/memory')} testID="li-memory" />
            <ListItem icon="cafe" title={t('season.cafes')} chevron onPress={() => router.push('/cafes')} testID="li-cafes" />
          </Card>
        </StateView>
      )}
    </ScreenContainer>
  );
}
