import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { PromptCard } from '@/components/ui/PromptCard';
import { LockedAnswerCard } from '@/components/ui/LockedAnswerCard';
import { AnswerCard } from '@/components/ui/AnswerCard';
import { ChartCard } from '@/components/ui/ChartCard';
import { Chip } from '@/components/ui/Chip';
import { Banner } from '@/components/ui/Banner';
import { EmptyState } from '@/components/ui/EmptyState';
import { StateView } from '@/components/StateView';
import { toast } from '@/components/ui/Toast';
import { haptics } from '@/lib/haptics';
import { useCircleHome } from '@/features/circle/useCircle';
import { useMyCircles } from '@/features/pool/usePool';
import { useAuth } from '@/features/auth/useAuth';
import { useMediaUrl, usePromptDays, useResponses, useSubmitResponse, useToday, type ResponseRow } from './api';
import { Composer } from './Composer';
import { HostCard } from './HostCard';
import { AppreciateSheet } from '@/features/appreciation/AppreciateSheet';
import { useSentNotes } from '@/features/appreciation/api';
import { reportTarget } from '@/features/safety/report';
import { clearDraft } from './draft';
import { submitErrorMessage } from './errors';
import { t } from '@/i18n';
import { useTrackOnce } from '@/lib/analytics';
import { spacing } from '@/theme/spacing';

function RevealedAnswer({ r, name, avatarKey, index, isYou, reveal, delay, appreciated, onAppreciate }: { r: ResponseRow; name: string; avatarKey: string | null; index: number; isYou: boolean; reveal: boolean; delay: number; appreciated: boolean; onAppreciate?: () => void }) {
  const media = useMediaUrl(r);
  return <AnswerCard name={name} avatarKey={avatarKey} index={index} kind={r.kind} body={r.body} mediaUrl={media.data} durationSec={r.duration_sec} isLate={r.is_late} isYou={isYou} reveal={reveal} revealDelayMs={delay} appreciated={appreciated} onAppreciate={isYou ? undefined : onAppreciate} onReport={isYou ? undefined : () => reportTarget({ type: 'response', id: r.id, userId: r.user_id })} testID={`answer-${r.user_id}`} />;
}

/** Today: prompt → composer (locked cards for others) → after submitting, everyone's answers reveal. */
export function TodayScreen() {
  const circles = useMyCircles();
  const circle = circles.data?.find((c) => ['active', 'paused'].includes(c.my_status) && ['online_phase', 'season', 'permanent', 'paused'].includes(c.status));
  const circleId = circle?.id;
  const uid = useAuth((s) => s.session?.user.id);
  const [day, setDay] = useState<number | undefined>(undefined);
  const home = useCircleHome(circleId);
  const days = usePromptDays(circleId);
  const today = useToday(circleId, day);
  const prompt = today.data?.prompt ?? null;
  const answeredMe = !!today.data?.my_response_id;
  const responses = useResponses(prompt?.id, answeredMe);
  const submit = useSubmitResponse(circleId ?? '', prompt?.id ?? '');
  const [fresh, setFresh] = useState<string | null>(null);
  useTrackOnce('prompt_viewed', !!prompt, prompt?.id);
  useTrackOnce('reveal_viewed', answeredMe && !!responses.data, prompt?.id);
  const sent = useSentNotes();
  const [noteFor, setNoteFor] = useState<{ responseId: string; name: string } | null>(null);
  const [errState, setError] = useState<{ id?: string; msg?: string }>({});
  const error = errState.id === prompt?.id ? errState.msg : undefined;

  const members = useMemo(() => home.data?.members.filter((m) => m.status === 'active' || m.status === 'paused') ?? [], [home.data]);
  const byUser = useMemo(() => new Map((responses.data ?? []).map((r) => [r.user_id, r])), [responses.data]);
  const answeredSet = useMemo(() => new Set((today.data?.answered ?? []).map((a) => a.user_id)), [today.data]);
  const ordered = useMemo(() => [...members].sort((a, b) => (a.is_me ? -1 : b.is_me ? 1 : 0)), [members]);

  const onSubmit = async (input: Parameters<typeof submit.mutate>[0]) => {
    setError({});
    try {
      const res = await submit.mutateAsync(input);
      if (prompt) void clearDraft(prompt.id);
      setFresh(prompt?.id ?? null);
      haptics.success();
      if (res.moderation === 'flagged') toast.info(t('today.heldForReview'));
      if (res.crisis) toast.info(t('today.crisis'));
    } catch (e) {
      setError({ id: prompt?.id, msg: submitErrorMessage((e as Error).message) });
    }
  };

  if (circles.isLoading) return <ScreenContainer><StateView loading>{null}</StateView></ScreenContainer>;
  if (!circleId) {
    return <ScreenContainer testID="screen-today"><EmptyState icon="circle" title={t('state.noCircleTitle')} message={t('state.noCircleBody')} /></ScreenContainer>;
  }
  const open = prompt && prompt.status !== 'closed';
  return (
    <ScreenContainer refreshing={today.isRefetching} onRefresh={() => { void today.refetch(); void responses.refetch(); }} testID="screen-today">
      <StateView loading={today.isLoading || home.isLoading} error={today.error ?? home.error} onRetry={() => void today.refetch()}>
        {(days.data?.length ?? 0) > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.md }} accessibilityRole="tablist">
            {days.data!.map((d) => <Chip key={d.day_number} label={`${t('common.day', { n: d.day_number })}${d.answered ? ' ✓' : ''}`} selected={(day ?? today.data?.day) === d.day_number || (!day && d.day_number === days.data![0].day_number)} onPress={() => setDay(d.day_number === days.data![0].day_number ? undefined : d.day_number)} testID={`chip-day-${d.day_number}`} />)}
          </ScrollView>
        ) : null}
        {!prompt ? (
          <EmptyState icon="hourglass" title={t('today.noneTitle')} message={t('today.noneBody')} />
        ) : (
          <View style={{ gap: spacing.lg }}>
            <PromptCard text={prompt.text} day={prompt.day_number} hostName={prompt.host_name} isHost={prompt.is_host} theme={prompt.theme} />
            {members.length ? <ChartCard title={t('insights.today')} subtitle={t('insights.todayHint')} value={answeredSet.size} total={members.length} color="orchid" /> : null}
            {prompt.status === 'closed' && !answeredMe ? <Banner tone="info" message={t('today.closed')} /> : null}
            {circleId ? <HostCard circleId={circleId} /> : null}

            {!answeredMe && open ? (
              <>
                <Composer promptId={prompt.id} day={today.data?.day ?? 0} kinds={prompt.allowed_kinds} submitting={submit.isPending} error={error} onSubmit={onSubmit} late={prompt.status === 'late'} />
                <Text variant="label" color="textSecondary">{t('today.othersLocked')}</Text>
                {ordered.filter((m) => !m.is_me).map((m, i) => (
                  <LockedAnswerCard key={m.user_id} name={m.first_name} avatarKey={m.avatar_key} index={i + 1} answered={answeredSet.has(m.user_id)} />
                ))}
              </>
            ) : null}

            {answeredMe ? (
              <>
                <Text variant="h3">{t('today.everyone')}</Text>
                <StateView loading={responses.isLoading} error={responses.error} onRetry={() => void responses.refetch()}>
                  {ordered.map((m, i) => {
                    const r = byUser.get(m.user_id);
                    return r ? (
                      <RevealedAnswer key={m.user_id} r={r} name={m.first_name} avatarKey={m.avatar_key} index={i} isYou={m.user_id === uid} reveal={fresh === prompt.id} delay={m.is_me ? 0 : 250 + i * 350} appreciated={sent.data?.has(r.id) ?? false} onAppreciate={() => setNoteFor({ responseId: r.id, name: m.first_name })} />
                    ) : (
                      <LockedAnswerCard key={m.user_id} name={m.first_name} avatarKey={m.avatar_key} index={i} answered={answeredSet.has(m.user_id)} />
                    );
                  })}
                </StateView>
              </>
            ) : null}
          </View>
        )}
      </StateView>
      <AppreciateSheet visible={!!noteFor} onClose={() => setNoteFor(null)} responseId={noteFor?.responseId ?? null} name={noteFor?.name ?? ''} />
    </ScreenContainer>
  );
}
