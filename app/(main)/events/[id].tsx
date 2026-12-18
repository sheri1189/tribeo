import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SchemaForm, type Field } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow } from '@/components/PersonRow';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { eventLine, type EventDetail } from '@/features/events/model';
import { optionsFor } from '@/features/onboarding/model';
import { useSignedUrl } from '@/features/onboarding/photos';
import { FriendPicker, useFriendOptions } from '@/features/social/FriendPicker';
import { act } from '@/features/social/RelationActions';
import { call, refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { formatDateTime } from '@/lib/format';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

type Sheet = 'cancel' | 'refer' | 'cancelEvent' | 'referralDecision' | null;

const STATUS_TONE: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'muted'> = {
  active: 'success',
  full: 'warning',
  draft: 'muted',
  completed: 'muted',
  cancelled: 'danger',
  expired: 'muted',
};

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useRpc<EventDetail>('event_detail', { p_id: id });
  useLive('events', ['event_detail', 'events_list'], `id=eq.${id}`);
  useLive('event_attendees', ['event_detail', 'events_list'], `event_id=eq.${id}`);
  useLive('event_invitations', ['event_detail', 'events_list'], `event_id=eq.${id}`);
  useLive('event_waitlist', ['event_detail', 'events_list'], `event_id=eq.${id}`);
  useLive('event_referrals', ['event_detail'], `event_id=eq.${id}`);
  useLive('event_cancellations', ['event_detail'], `event_id=eq.${id}`);

  const e = query.data;
  const cover = useSignedUrl('media', e?.cover ?? undefined);
  const friends = useFriendOptions(e?.attendees.map((a) => a.user_id));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [referralDecision, setReferralDecision] = useState<{ id: string; accept: boolean; name: string } | null>(null);
  const [invite, setInvite] = useState<string[]>([]);

  const run = async (fn: string, args: Record<string, unknown>, done?: string) => {
    const ok = await act(fn, args, done);
    await refresh('event_detail', 'events_list');
    return ok;
  };
  const submit = async (fn: string, args: Record<string, unknown>) => {
    const r = await call(fn, args);
    if (r.ok) {
      setSheet(null);
      setReferralDecision(null);
      await refresh('event_detail', 'events_list');
    }
    return r;
  };

  const open = e && ['active', 'full'].includes(e.status);
  const availableSeats = e ? (e.available_seats ?? Math.max(0, e.total_seats - e.confirmed_count)) : 0;

  const forms: Record<Exclude<Sheet, null>, {
    title: string;
    intro?: React.ReactNode;
    fields: Field[];
    check?: (v: Record<string, unknown>) => Record<string, string | undefined>;
    label: string;
    send: (v: Record<string, unknown>) => ReturnType<typeof submit>;
  }> = {
    cancel: {
      title: t('events.cancelAttendance'),
      fields: [
        { name: 'reason', type: 'select', label: t('report.reason'), options: optionsFor('cancelReason', ['schedule_conflict', 'emergency', 'not_well', 'other']), required: true },
        { name: 'note', type: 'area', label: t('events.note'), placeholder: t('events.notePlaceholder'), max: 300 },
      ],
      check: (v) => (v.reason === 'other' && !String(v.note ?? '').trim() ? { note: t('forms.required') } : {}),
      label: t('events.cancelAttendance'),
      send: (v) => submit('cancel_attendance', { p_id: id, p_reason: v.reason, p_note: v.note }),
    },
    refer: {
      title: t('events.bringFriend'),
      intro: <Banner tone={availableSeats > 0 ? 'info' : 'warning'} message={t('events.availableSeats', { n: availableSeats })} />,
      fields: [
        { name: 'friend', type: 'select', label: t('events.friend'), options: friends, required: true },
        { name: 'message', type: 'area', label: t('forms.requestMessage.label'), placeholder: t('events.referPlaceholder'), required: true, max: 200 },
      ],
      label: t('common.send'),
      send: (v) => submit('refer_friend', { p_event: id, p_friend: v.friend, p_message: v.message }),
    },
    cancelEvent: {
      title: t('events.cancelEvent'),
      fields: [{ name: 'reason', type: 'area', label: t('report.reason'), required: true, max: 300 }],
      label: t('events.cancelEvent'),
      send: (v) => submit('cancel_event', { p_id: id, p_reason: v.reason }),
    },
    referralDecision: {
      title: referralDecision?.accept ? t('events.approveReferral', { name: referralDecision.name }) : t('events.declineReferral', { name: referralDecision?.name ?? '' }),
      fields: [{ name: 'note', type: 'area', label: t('events.note'), placeholder: t('events.referralNotePlaceholder'), max: 200 }],
      label: referralDecision?.accept ? t('social.accept') : t('social.decline'),
      send: (v) => submit('decide_referral', { p_id: referralDecision?.id, p_accept: referralDecision?.accept ?? false, p_note: v.note }),
    },
  };
  const form = sheet ? forms[sheet] : null;

  return (
    <Screen title={e?.title ?? t('tabs.events')} testID="screen-event" right={e?.mine && (open || e.status === 'draft') ? <IconButton icon="edit" label={t('events.edit')} onPress={() => router.push({ pathname: '/(main)/events/form', params: { id } } as never)} /> : undefined}>
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()} skeleton={<SkeletonList />}
        empty={!query.isPending && !e} emptyProps={{ icon: 'calendar', title: t('common.notFound') }}>
        {e ? (
          <>
            {cover ? <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Badge label={t(`events.status.${e.status}`)} tone={STATUS_TONE[e.status] ?? 'primary'} />
              <Badge label={e.category} tone="muted" />
              <Badge label={t('events.availableSeats', { n: availableSeats })} tone={availableSeats > 0 ? 'primary' : 'warning'} />
            </View>
            {e.status === 'cancelled' ? <Banner tone="error" message={`${t('events.status.cancelled')}: ${e.cancel_reason ?? ''}`} /> : null}
            <Text variant="bodySmall" color="textSecondary">{eventLine(e)}</Text>
            {e.address ? <Text variant="bodySmall" color="textSecondary">{e.address}</Text> : null}
            <Text variant="caption" color="textMuted">{t('map.pinnedApprox', { lat: e.latitude.toFixed(2), lng: e.longitude.toFixed(2) })}</Text>
            <Text variant="body">{e.description}</Text>
            {e.instructions ? <Banner message={e.instructions} /> : null}
            {(e.shared_tribes?.length || e.shared_communities?.length) ? (
              <Text variant="caption" color="textMuted">
                {t('events.sharedIn', {
                  names: [...(e.shared_tribes ?? []).map((x) => x.name), ...(e.shared_communities ?? []).map((x) => x.name)].join(', '),
                })}
              </Text>
            ) : null}
            <Text variant="caption" color="textMuted">{t('events.closes', { at: formatDateTime(e.registration_closes_at) })}</Text>
            <Button title={t('discover.directions')} leadingIcon="directions" variant="secondary" size="md" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${e.latitude},${e.longitude}`)} />
            <Button title={t('planner.save')} leadingIcon="heart" variant="secondary" size="md" testID="btn-save-event"
              onPress={() => void call('save_activity', { p_kind: 'event', p_id: id }).then((r) => (r.ok ? toast.success(t('planner.savedActivity')) : toast.error(r.message)))} />
            <PersonRow person={e.host} subtitle={t('events.host')} />

            {e.mine || !open ? null : e.invitation_id ? (
              <>
                <Button title={t('social.accept')} leadingIcon="check" onPress={() => void run('respond_event_invitation', { p_id: e.invitation_id, p_accept: true })} />
                <Button title={t('social.decline')} leadingIcon="close" variant="secondary" onPress={() => void run('respond_event_invitation', { p_id: e.invitation_id, p_accept: false })} />
              </>
            ) : e.my_status === 'confirmed' ? (
              <>
                <Banner tone="success" message={t('events.youreGoing')} />
                {e.allow_referrals ? <Button title={t('events.bringFriend')} leadingIcon="userAdd" variant="secondary" size="md" onPress={() => setSheet('refer')} /> : null}
                <Button title={t('events.cancelAttendance')} leadingIcon="close" variant="ghost" size="md" onPress={() => setSheet('cancel')} />
              </>
            ) : e.my_status === 'waitlisted' ? (
              <Button title={t('events.leaveWaitlist', { n: e.waitlist_position ?? 1 })} leadingIcon="hourglass" variant="secondary" onPress={() => void run('cancel_attendance', { p_id: id, p_reason: null })} />
            ) : (
              <Button title={e.confirmed_count >= e.total_seats ? (e.waitlist_enabled ? t('events.joinWaitlist') : t('events.full')) : t('events.join')} leadingIcon="check"
                disabled={e.confirmed_count >= e.total_seats && !e.waitlist_enabled} onPress={() => void run('join_event', { p_id: id })} testID="btn-join-event" />
            )}

            {e.referrals.length ? <Text variant="h3">{t('events.referralRequests')}</Text> : null}
            {e.referrals.map((r) => (
              <Card key={r.id}>
                <PersonRow person={r.friend} subtitle={t('events.referredBy', { name: r.referrer.first_name ?? '' })} trailing={
                  <>
                    <IconButton icon="check" label={t('social.accept')} onPress={() => { setReferralDecision({ id: r.id, accept: true, name: r.friend.first_name ?? '' }); setSheet('referralDecision'); }} />
                    <IconButton icon="close" label={t('social.decline')} onPress={() => { setReferralDecision({ id: r.id, accept: false, name: r.friend.first_name ?? '' }); setSheet('referralDecision'); }} />
                  </>
                } />
                <Text variant="bodySmall" color="textSecondary">“{r.message}”</Text>
              </Card>
            ))}

            {e.my_referrals?.length ? (
              <>
                <Text variant="h3">{t('events.myReferrals')}</Text>
                {e.my_referrals.map((mr) => (
                  <Card key={mr.id}>
                    <PersonRow person={mr.friend} subtitle={t(`events.referralStatus.${mr.status}`)} />
                    <Text variant="bodySmall" color="textSecondary">“{mr.message}”</Text>
                    {mr.response_note ? <Text variant="caption" color="textMuted">{mr.response_note}</Text> : null}
                  </Card>
                ))}
              </>
            ) : null}

            {e.mine && open ? (
              <>
                <FriendPicker label={t('events.inviteFriends')} value={invite} onChange={setInvite} exclude={e.attendees.map((a) => a.user_id)} />
                {invite.length ? <Button title={t('tribes.invite')} leadingIcon="send" size="md" onPress={() => void run('invite_to_event', { p_id: id, p_user_ids: invite }, t('invite.sendDone')).then(() => setInvite([]))} /> : null}
              </>
            ) : null}

            {e.attendees.length ? <Text variant="h3">{t('events.attendees')}</Text> : null}
            {e.attendees.map((a) => (
              <PersonRow
                key={a.user_id}
                person={a}
                trailing={e.mine && open ? (
                  <IconButton icon="userX" label={t('common.remove')} onPress={async () => {
                    if (await confirm({ title: t('events.removeAttendeeTitle', { name: a.first_name ?? '' }), destructive: true, icon: 'userX' })) {
                      await run('remove_event_attendee', { p_id: id, p_user: a.user_id });
                    }
                  }} />
                ) : undefined}
              />
            ))}

            {e.mine && e.pending_invitations?.length ? (
              <>
                <Text variant="h3">{t('events.pendingInvites')}</Text>
                {e.pending_invitations.map((pi) => (
                  <PersonRow key={pi.id} person={pi.user} subtitle={pi.source === 'referral' ? t('events.referralInvite') : t('events.directInvite')} />
                ))}
              </>
            ) : null}

            {e.mine && e.waitlist?.length ? (
              <>
                <Text variant="h3">{t('events.waitlistTitle', { n: e.waitlist.length })}</Text>
                {e.waitlist.map((w, idx) => (
                  <PersonRow key={w.user_id} person={w} subtitle={t('events.waitlistRank', { n: idx + 1 })} />
                ))}
              </>
            ) : null}

            {e.mine && e.cancellations?.length ? (
              <>
                <Text variant="h3">{t('events.cancellationsTitle')}</Text>
                {e.cancellations.map((c) => (
                  <Card key={c.id}>
                    <PersonRow person={c.user} subtitle={`${t(`options.cancelReason.${c.reason}`)} · ${formatDateTime(c.created_at)}`} />
                    {c.note ? <Text variant="bodySmall" color="textSecondary">“{c.note}”</Text> : null}
                  </Card>
                ))}
              </>
            ) : null}

            {e.mine && (open || e.status === 'draft') ? (
              <Button title={t('events.cancelEvent')} leadingIcon="trash" variant="danger" size="md" onPress={() => setSheet('cancelEvent')} />
            ) : null}
            {e.mine ? null : <Button title={t('report.title')} leadingIcon="report" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'event', id, user: e.host.user_id } } as never)} />}
          </>
        ) : null}
      </StateView>
      <BottomSheet visible={!!form} onClose={() => { setSheet(null); setReferralDecision(null); }} title={form?.title}>
        {form ? (
          <View style={{ gap: 12 }}>
            {form.intro}
            <SchemaForm key={`${sheet}:${referralDecision?.id ?? ''}`} fields={form.fields} check={form.check} submitLabel={form.label} onSubmit={form.send} />
          </View>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({ cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.card } });
