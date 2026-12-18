import React, { useMemo } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FormScreen } from '@/components/form/FormScreen';
import type { Errors, Field, Values } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { SkeletonList } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { splitIso, toIso, type EventDetail } from '@/features/events/model';
import { optionsFor } from '@/features/onboarding/model';
import { useFriendOptions } from '@/features/social/FriendPicker';
import { useCategories } from '@/lib/categories';
import { call, refresh, useRpc, type CallResult } from '@/lib/rpc';
import { t } from '@/i18n';

type Tribes = { mine: { id: string; name: string }[] };
type Community = { id: string; name: string; joined: boolean };

const CURRENCIES = [
  { value: 'USD', label: 'USD ($)' },
  { value: 'CAD', label: 'CAD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
];

function initial(e?: EventDetail): Values {
  if (!e) return { visibility: 'public', cost_currency: 'USD' };
  const s = splitIso(e.starts_at);
  const end = splitIso(e.ends_at);
  const close = splitIso(e.registration_closes_at);
  return {
    ...e,
    cover_path: e.cover ?? '',
    date: s.date,
    start_time: s.time,
    end_time: end.time,
    closes_date: close.date,
    closes_time: close.time,
    total_seats: String(e.total_seats),
    cost_amount: e.cost_amount ? String(e.cost_amount) : '',
    cost_currency: e.cost_currency ?? 'USD',
    community_ids: e.community_ids ?? [],
    place: { latitude: e.latitude, longitude: e.longitude },
  };
}

export default function EventForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const categories = useCategories('event');
  const friends = useFriendOptions();
  const tribes = useRpc<Tribes>('tribes_home', { p_search: '' });
  const communities = useRpc<Community[]>('communities_list', { p_search: '' });
  const existing = useRpc<EventDetail>('event_detail', { p_id: id }, { enabled: !!id });
  const title = id ? t('events.edit') : t('events.create');

  const joinedCommunities = useMemo(
    () => (communities.data ?? []).filter((c) => c.joined).map((c) => ({ value: c.id, label: c.name })),
    [communities.data],
  );

  if (id && !existing.data) {
    return (
      <Screen title={title}>
        <StateView loading={existing.isPending} error={existing.error} onRetry={() => void existing.refetch()} skeleton={<SkeletonList />} empty={!existing.isPending} emptyProps={{ icon: 'calendar', title: t('common.notFound') }}>
          {null}
        </StateView>
      </Screen>
    );
  }

  const checkTimes = (v: Values): Errors => {
    const out: Errors = {};
    const startsAt = toIso(v.date, v.start_time);
    const endsAt = toIso(v.date, v.end_time);
    if (startsAt && new Date(startsAt).getTime() < Date.now()) {
      out.date = t('events.dateInPast');
    }
    if (startsAt && endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      out.end_time = t('events.endAfterStart');
    }
    const closesAt = toIso(v.closes_date, v.closes_time);
    if (startsAt && closesAt && new Date(closesAt).getTime() > new Date(startsAt).getTime()) {
      out.closes_date = t('events.closesBeforeStart');
    }
    return out;
  };

  const save = async (v: Values, publish: boolean): Promise<CallResult<string>> => {
    const place = v.place as { latitude: number; longitude: number } | null;
    const startsAt = toIso(v.date, v.start_time);
    const endsAt = toIso(v.date, v.end_time);
    const closesAt = toIso(v.closes_date, v.closes_time) || startsAt;
    const p = {
      ...v,
      publish,
      starts_at: startsAt,
      ends_at: endsAt,
      registration_closes_at: closesAt,
      latitude: place?.latitude,
      longitude: place?.longitude,
    };
    const r = await call<string>('save_event', { p, p_id: id ?? null });
    if (r.ok) {
      await refresh('events_list', 'event_detail');
      if (id) router.back();
      else router.replace({ pathname: '/(main)/events/[id]', params: { id: r.data } } as never);
    }
    return r;
  };

  const draft = !id || existing.data?.status === 'draft';
  const fields: Field[] = [
    { name: 'cover_path', type: 'image', label: t('events.cover'), bucket: 'media', aspect: [16, 9] },
    { name: 'title', label: t('events.title'), placeholder: t('events.titlePlaceholder'), required: true, min: 3, max: 80, icon: 'edit' },
    { name: 'category_id', type: 'select', label: t('tribes.category'), options: categories, required: true },
    { name: 'description', type: 'area', label: t('tribes.description'), placeholder: t('events.descriptionPlaceholder'), required: true, max: 1000 },
    { name: 'date', type: 'date', label: t('events.date'), placeholder: 'MM / DD / YYYY', required: true },
    { name: 'start_time', type: 'time', label: t('events.start'), placeholder: '06:00 PM', required: true },
    { name: 'end_time', type: 'time', label: t('events.end'), placeholder: '08:00 PM', required: true },
    { name: 'closes_date', type: 'date', label: t('events.closesDate'), placeholder: 'MM / DD / YYYY' },
    { name: 'closes_time', type: 'time', label: t('events.closesTime'), placeholder: '06:00 PM' },
    { name: 'venue_name', label: t('events.venue'), placeholder: t('events.venuePlaceholder'), required: true, max: 120, icon: 'cafe' },
    { name: 'address', label: t('events.address'), placeholder: t('events.addressPlaceholder'), max: 200, icon: 'map' },
    { name: 'place', type: 'place', label: t('events.place'), required: true },
    { name: 'total_seats', type: 'number', label: t('events.totalSeats'), placeholder: 'e.g. 10', required: true, min: 1, max: 500, icon: 'users' },
    { name: 'waitlist_enabled', type: 'switch', label: t('events.waitlist') },
    { name: 'visibility', type: 'select', label: t('events.visibility'), options: optionsFor('eventVisibility', ['public', 'friends', 'tribes', 'invite']), required: true, icon: 'shield' },
    { name: 'friend_ids', type: 'chips', label: t('events.inviteFriends'), options: friends },
    { name: 'tribe_ids', type: 'chips', label: t('events.shareWith'), options: (tribes.data?.mine ?? []).map((x) => ({ value: x.id, label: x.name })) },
    { name: 'community_ids', type: 'chips', label: t('events.shareWithCommunities'), options: joinedCommunities },
    { name: 'cost_amount', type: 'number', label: t('events.cost'), placeholder: 'e.g. 15', min: 0, max: 100000, icon: 'card' },
    { name: 'cost_currency', type: 'select', label: t('events.currency'), options: CURRENCIES, visible: (v) => Boolean(String(v.cost_amount ?? '').trim()) },
    { name: 'instructions', type: 'area', label: t('events.instructions'), placeholder: t('events.instructionsPlaceholder'), max: 500 },
    { name: 'allow_referrals', type: 'switch', label: t('events.allowReferrals') },
  ];

  return (
    <FormScreen
      title={title}
      initial={initial(existing.data)}
      fields={fields}
      check={checkTimes}
      submitLabel={draft ? t('events.publish') : t('common.save')}
      onSubmit={(v) => save(v, true)}
      secondary={draft ? [{
        title: t('events.saveDraft'),
        icon: 'download',
        testID: 'btn-draft',
        onPress: async (v) => {
          const r = await save(v, false);
          if (!r.ok) toast.error(r.message);
        },
      }] : undefined}
    />
  );
}
