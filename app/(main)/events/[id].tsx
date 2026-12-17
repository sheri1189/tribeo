import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SchemaForm, type Field } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow } from '@/components/PersonRow';
import { Banner } from '@/components/ui/Banner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { eventLine, type EventDetail } from '@/features/events/model';
import { optionsFor } from '@/features/onboarding/model';
import { useSignedUrl } from '@/features/onboarding/photos';
import { FriendPicker, useFriendOptions } from '@/features/social/FriendPicker';
import { act } from '@/features/social/RelationActions';
import { call, refresh, useRpc } from '@/lib/rpc';
import { formatDateTime } from '@/lib/format';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

type Sheet = 'cancel' | 'refer' | 'cancelEvent' | null;

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useRpc<EventDetail>('event_detail', { p_id: id });
  const e = query.data;
  const cover = useSignedUrl('media', e?.cover ?? undefined);
  const friends = useFriendOptions(e?.attendees.map((a) => a.user_id));
  const [sheet, setSheet] = useState<Sheet>(null);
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
      await refresh('event_detail', 'events_list');
    }
    return r;
  };
  const open = e && ['active', 'full'].includes(e.status);
  const forms: Record<Exclude<Sheet, null>, { title: string; fields: Field[]; label: string; send: (v: Record<string, unknown>) => ReturnType<typeof submit> }> = {
    cancel: {
      title: t('events.cancelAttendance'),
      fields: [
        { name: 'reason', type: 'select', label: t('report.reason'), options: optionsFor('cancelReason', ['schedule_conflict', 'emergency', 'not_well', 'other']), required: true },
        { name: 'note', type: 'area', label: t('events.note'), placeholder: t('events.notePlaceholder'), max: 300 },
      ],
      label: t('events.cancelAttendance'),
      send: (v) => submit('cancel_attendance', { p_id: id, p_reason: v.reason, p_note: v.note }),
    },
    refer: {
      title: t('events.bringFriend'),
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
  };
  const form = sheet ? forms[sheet] : null;

  return (
    <Screen title={e?.title ?? t('tabs.events')} testID="screen-event" right={e?.mine && (open || e.status === 'draft') ? <IconButton icon="edit" label={t('events.edit')} onPress={() => router.push({ pathname: '/(main)/events/form', params: { id } } as never)} /> : undefined}>
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()}>
        {e ? (
          <>
            {cover ? <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" /> : null}
            {e.status === 'cancelled' ? <Banner tone="error" message={`${t('events.status.cancelled')}: ${e.cancel_reason ?? ''}`} /> : null}
            {e.status !== 'cancelled' ? <Text variant="caption" color="textMuted">{t(`events.status.${e.status}`)}</Text> : null}
            <Text variant="bodySmall" color="textSecondary">{eventLine(e)}</Text>
            {e.address ? <Text variant="bodySmall" color="textSecondary">{e.address}</Text> : null}
            <Text variant="body">{e.description}</Text>
            {e.instructions ? <Banner message={e.instructions} /> : null}
            <Text variant="caption" color="textMuted">{t('events.closes', { at: formatDateTime(e.registration_closes_at) })}</Text>
            <Button title={t('discover.directions')} leadingIcon="directions" variant="secondary" size="md" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${e.latitude},${e.longitude}`)} />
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
            {e.referrals.map((r) => (
              <View key={r.id}>
                <PersonRow person={r.friend} subtitle={t('events.referredBy', { name: r.referrer.first_name ?? '' })} trailing={
                  <>
                    <IconButton icon="check" label={t('social.accept')} onPress={() => void run('decide_referral', { p_id: r.id, p_accept: true })} />
                    <IconButton icon="close" label={t('social.decline')} onPress={() => void run('decide_referral', { p_id: r.id, p_accept: false })} />
                  </>
                } />
                <Text variant="bodySmall" color="textSecondary">“{r.message}”</Text>
              </View>
            ))}
            {e.mine && open ? (
              <>
                <FriendPicker label={t('events.inviteFriends')} value={invite} onChange={setInvite} exclude={e.attendees.map((a) => a.user_id)} />
                {invite.length ? <Button title={t('tribes.invite')} leadingIcon="send" size="md" onPress={() => void run('invite_to_event', { p_id: id, p_user_ids: invite }, t('invite.sendDone')).then(() => setInvite([]))} /> : null}
                <Button title={t('events.cancelEvent')} leadingIcon="trash" variant="danger" size="md" onPress={() => setSheet('cancelEvent')} />
              </>
            ) : null}
            {e.attendees.length ? <Text variant="h3">{t('events.attendees')}</Text> : null}
            {e.attendees.map((a) => <PersonRow key={a.user_id} person={a} />)}
            {e.mine ? null : <Button title={t('report.title')} leadingIcon="report" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'event', id, user: e.host.user_id } } as never)} />}
          </>
        ) : null}
      </StateView>
      <BottomSheet visible={!!form} onClose={() => setSheet(null)} title={form?.title}>
        {form ? <SchemaForm key={sheet} fields={form.fields} submitLabel={form.label} onSubmit={form.send} /> : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({ cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.card } });
