import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { CircleRing, CircleLegend } from '@/components/ui/CircleRing';
import { ProgressArc } from '@/components/ui/ProgressArc';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StateView } from '@/components/StateView';
import { useCircleHome, type HomeMember } from './useCircle';
import { useInterestsCatalog } from '@/features/onboarding/queries';
import { useNow } from '@/lib/useTime';
import { formatCountdown, msUntil } from '@/lib/time';
import { REVEAL_DAYS, VIDEO_UNLOCK_DAY } from '@/lib/constants';
import { canUseGroupVideo, revealStage } from './reveal';
import { CircleInsights } from './CircleInsights';
import { MembershipCard } from './MembershipCard';
import { SeatActions } from './SeatActions';
import { t } from '@/i18n';
import { useTrackOnce } from '@/lib/analytics';
import { spacing } from '@/theme/spacing';

/** Circle Home: six seats (filled segment = answered today), Day-N arc to the Day-30 video unlock, today's prompt entry. */
export function CircleHome({ circleId }: { circleId: string }) {
  const router = useRouter();
  const q = useCircleHome(circleId);
  const catalog = useInterestsCatalog();
  const now = useNow(1000);
  const [seat, setSeat] = useState<HomeMember | null>(null);
  const home = q.data;
  const day = home?.circle.day ?? 0;
  const label = (slug: string) => catalog.data?.find((i) => i.slug === slug)?.label ?? slug;
  const unlockMs = msUntil(home?.circle.video_unlocks_at, now);
  const unlocked = canUseGroupVideo(home?.circle.video_unlocks_at, now);
  const members = home?.members.filter((m) => m.status === 'active' || m.status === 'paused') ?? [];
  const answered = members.filter((m) => m.answered_today).length;
  useTrackOnce('video_unlocked', unlocked, circleId);

  return (
    <ScreenContainer refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="screen-circle-home">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text variant="caption" color="textMuted">{home?.circle.name}</Text>
            <Text variant="h1" accessibilityRole="header">{t('common.day', { n: Math.max(day, 1) })}</Text>
          </View>
          <Badge label={t(`circle.stage.${revealStage(day)}`)} tone="primary" icon="unlocked" />
        </View>

        <View style={{ alignItems: 'center', marginVertical: spacing.xl }}>
          <CircleRing
            members={members.map((m) => ({ id: m.user_id, name: m.first_name, avatarKey: m.avatar_key, isYou: m.is_me, answered: m.answered_today }))}
            size={300}
            onPressMember={(m) => setSeat(members.find((x) => x.user_id === m.id) ?? null)}
          >
            <Text variant="h2">{answered}/{members.length}</Text>
            <Text variant="caption" color="textMuted">{t('circle.answeredToday')}</Text>
          </CircleRing>
          <CircleLegend />
        </View>

        <Text variant="bodySmall" color="textMuted" align="center">{t('ring.about')}</Text>

        <Card glow>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
            <ProgressArc progress={Math.min(1, day / VIDEO_UNLOCK_DAY)} size={96} label={t('circle.videoProgress', { day, total: VIDEO_UNLOCK_DAY })}>
              <Text variant="h3">{Math.min(day, VIDEO_UNLOCK_DAY)}</Text>
              <Text variant="caption" color="textMuted">/ {VIDEO_UNLOCK_DAY}</Text>
            </ProgressArc>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{unlocked ? t('circle.videoReady') : t('circle.videoSoon')}</Text>
              <Text variant="caption" color="textMuted">{unlocked ? t('circle.videoReadySub') : t('circle.videoCountdown', { time: formatCountdown(unlockMs) })}</Text>
            </View>
          </View>
        </Card>

        {unlocked ? (
          <Button title={t('video.join')} leadingIcon="video" onPress={() => router.push({ pathname: '/room/[circleId]', params: { circleId, mode: 'video' } })} testID="btn-join-video" />
        ) : day >= REVEAL_DAYS.audioCalls ? (
          <Button title={t('video.joinAudio')} leadingIcon="mic" variant="secondary" onPress={() => router.push({ pathname: '/room/[circleId]', params: { circleId, mode: 'audio' } })} testID="btn-join-audio" />
        ) : null}
        <Button title={t('circle.openToday')} leadingIcon="tabToday" onPress={() => router.navigate('/(main)/today')} testID="btn-open-today" />
        <CircleInsights circleId={circleId} day={day} />
        <MembershipCard circleId={circleId} paused={home?.my_status === 'paused'} />
      </StateView>

      <BottomSheet visible={!!seat} onClose={() => setSeat(null)} title={seat?.first_name}>
        {seat ? (
          <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
            <Text variant="bodyStrong">{seat.shared_interests.map(label).join(' · ') || seat.interests.slice(0, 5).map(label).join(' · ')}</Text>
            {seat.why_fit ? <Text variant="body" color="petal">{seat.why_fit}</Text> : null}
            <Badge label={seat.answered_today ? t('circle.answeredBadge') : t('circle.notAnswered')} tone={seat.answered_today ? 'success' : 'muted'} />
            {seat.is_me ? null : <SeatActions userId={seat.user_id} name={seat.first_name} onDone={() => setSeat(null)} />}
          </View>
        ) : null}
      </BottomSheet>
    </ScreenContainer>
  );
}
