import React, { useState } from 'react';
import { View } from 'react-native';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { CircleRing, CircleLegend } from '@/components/ui/CircleRing';
import { MemberSeat } from '@/components/ui/MemberSeat';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { confirm } from '@/components/ui/Dialog';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { useCircleHome, useRespondToInvite, type HomeMember } from './useCircle';
import { useInterestsCatalog } from '@/features/onboarding/queries';
import { useNow } from '@/lib/useTime';
import { formatCountdown, msUntil } from '@/lib/time';
import { t } from '@/i18n';
import { useTrackOnce } from '@/lib/analytics';
import { spacing } from '@/theme/spacing';

/** "Meet your Circle": animated seats, tap a seat for first name + what you share, then accept/decline within the deadline. */
export function CircleReveal({ circleId }: { circleId: string }) {
  const q = useCircleHome(circleId);
  const respond = useRespondToInvite(circleId);
  const catalog = useInterestsCatalog();
  const now = useNow(1000);
  const [seat, setSeat] = useState<HomeMember | null>(null);
  const home = q.data;
  const label = (slug: string) => catalog.data?.find((i) => i.slug === slug)?.label ?? slug;
  const invited = home?.my_status === 'invited';
  useTrackOnce('circle_invite_viewed', invited, circleId);
  const left = msUntil(home?.circle.invite_deadline, now);
  const expired = !!home?.circle.invite_deadline && left <= 0;

  const decide = async (accept: boolean) => {
    if (!accept && !(await confirm({ title: t('circle.declineTitle'), message: t('circle.declineBody'), confirmLabel: t('circle.decline'), destructive: true, icon: 'close' }))) return;
    try {
      await respond.mutateAsync(accept);
      if (accept) toast.success(t('circle.accepted'));
    } catch (e) {
      const m = (e as Error).message ?? '';
      toast.error(m.includes('invite_expired') ? t('circle.expired') : m.includes('decline_limit') ? t('circle.declineLimit') : t('common.genericError'));
    }
  };

  const members = home?.members ?? [];
  return (
    <ScreenContainer refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="screen-circle-reveal"
      footer={invited ? (
        <View style={{ gap: spacing.sm }}>
          <Button leadingIcon="success" title={t('circle.accept')} onPress={() => void decide(true)} loading={respond.isPending} disabled={expired} testID="btn-accept" />
          <Button leadingIcon="close" title={t('circle.decline')} variant="ghost" onPress={() => void decide(false)} disabled={respond.isPending || expired} testID="btn-decline" />
        </View>
      ) : undefined}>
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>
        <Text variant="h1" align="center" accessibilityRole="header">{invited ? t('circle.meetTitle') : t('circle.waitingTitle')}</Text>
        <Text variant="body" color="textSecondary" align="center" style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
          {invited ? t('circle.meetSub') : t('circle.waitingSub', { n: home?.active_count ?? 0 })}
        </Text>
        <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
          <CircleRing
            members={members.map((m) => ({ id: m.user_id, name: m.first_name, avatarKey: m.avatar_key, isYou: m.is_me, answered: m.status === 'active' }))}
            size={290}
            onPressMember={(m) => setSeat(members.find((x) => x.user_id === m.id) ?? null)}
          />
          <CircleLegend answeredLabel={t('ring.joined')} waitingLabel={t('ring.pending')} />
        </View>
        {invited && home?.circle.invite_deadline ? (
          expired ? <Banner tone="warning" message={t('circle.expired')} /> : <View style={{ alignItems: 'center' }}><Badge label={t('circle.timeLeft', { time: formatCountdown(left) })} tone="gold" icon="countdown" /></View>
        ) : null}
        {!invited && home ? <Banner tone="info" message={t('circle.waitingHint')} /> : null}
        <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
          {members.map((m, i) => (
            <MemberSeat key={m.user_id} name={m.first_name} avatarKey={m.avatar_key} index={i} sharedInterests={m.shared_interests.map(label)} whyFit={m.is_me ? m.why_fit : null} revealed delayMs={250 + i * 220} isYou={m.is_me} />
          ))}
        </View>
      </StateView>
      <BottomSheet visible={!!seat} onClose={() => setSeat(null)} title={seat?.first_name}>
        {seat ? (
          <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
            <Text variant="body" color="textSecondary">{seat.shared_interests.length ? t('circle.shared') : t('circle.noShared')}</Text>
            <Text variant="bodyStrong">{seat.shared_interests.map(label).join(' · ')}</Text>
            {seat.why_fit ? <Text variant="body" color="petal">{seat.why_fit}</Text> : null}
          </View>
        ) : null}
      </BottomSheet>
    </ScreenContainer>
  );
}
