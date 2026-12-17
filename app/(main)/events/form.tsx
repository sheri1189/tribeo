import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FormScreen } from '@/components/form/FormScreen';
import type { Values } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { SkeletonList } from '@/components/ui/Skeleton';
import { splitIso, toIso, type EventDetail } from '@/features/events/model';
import { optionsFor } from '@/features/onboarding/model';
import { useCategories } from '@/lib/categories';
import { call, refresh, useRpc, type CallResult } from '@/lib/rpc';
import { t } from '@/i18n';

type Tribes = { mine: { id: string; name: string }[] };

function initial(e?: EventDetail): Values {
  if (!e) return { visibility: 'public' };
  const s = splitIso(e.starts_at);
  const end = splitIso(e.ends_at);
  const close = splitIso(e.registration_closes_at);
  return {
    ...e, cover_path: e.cover ?? '', date: s.date, start_time: s.time, end_time: end.time, closes_date: close.date, closes_time: close.time,
    total_seats: String(e.total_seats), cost_amount: e.cost_amount ? String(e.cost_amount) : '', place: { latitude: e.latitude, longitude: e.longitude },
  };
}

export default function EventForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const categories = useCategories('event');
  const tribes = useRpc<Tribes>('tribes_home', { p_search: '' });
  const existing = useRpc<EventDetail>('event_detail', { p_id: id }, { enabled: !!id });
  const title = id ? t('events.edit') : t('events.create');
  if (id && !existing.data) return <Screen title={title}><SkeletonList /></Screen>;

  const save = async (v: Values, publish: boolean): Promise<CallResult<string>> => {
    const place = v.place as { latitude: number; longitude: number } | null;
    const startsAt = toIso(v.date, v.start_time);
    const p = {
      ...v, publish, starts_at: startsAt, ends_at: toIso(v.date, v.end_time),
      registration_closes_at: toIso(v.closes_date, v.closes_time) || startsAt,
      latitude: place?.latitude, longitude: place?.longitude,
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

  return (
    <FormScreen
      title={title}
      initial={initial(existing.data)}
      fields={[
        { name: 'cover_path', type: 'image', label: t('events.cover'), bucket: 'media', aspect: [16, 9] },
        { name: 'title', label: t('events.title'), placeholder: t('events.titlePlaceholder'), required: true, min: 3, max: 80, icon: 'edit' },
        { name: 'category_id', type: 'select', label: t('tribes.category'), options: categories, required: true },
        { name: 'description', type: 'area', label: t('tribes.description'), required: true, max: 1000 },
        { name: 'date', type: 'date', label: t('events.date'), placeholder: 'MM/DD/YYYY', required: true },
        { name: 'start_time', type: 'time', label: t('events.start'), required: true },
        { name: 'end_time', type: 'time', label: t('events.end'), required: true },
        { name: 'closes_date', type: 'date', label: t('events.closesDate') },
        { name: 'closes_time', type: 'time', label: t('events.closesTime') },
        { name: 'venue_name', label: t('events.venue'), placeholder: 'Riverside Park', required: true, max: 120, icon: 'cafe' },
        { name: 'address', label: t('events.address'), max: 200, icon: 'map' },
        { name: 'place', type: 'place', label: t('events.place'), required: true },
        { name: 'total_seats', type: 'number', label: t('events.totalSeats'), required: true, min: 1, max: 500, icon: 'users' },
        { name: 'waitlist_enabled', type: 'switch', label: t('events.waitlist') },
        { name: 'visibility', type: 'select', label: t('events.visibility'), options: optionsFor('eventVisibility', ['public', 'friends', 'tribes', 'invite']), required: true, icon: 'shield' },
        { name: 'tribe_ids', type: 'chips', label: t('events.shareWith'), options: (tribes.data?.mine ?? []).map((x) => ({ value: x.id, label: x.name })) },
        { name: 'cost_amount', type: 'number', label: t('events.cost'), placeholder: '0', min: 0, max: 100000, icon: 'card' },
        { name: 'instructions', type: 'area', label: t('events.instructions'), max: 500 },
        { name: 'allow_referrals', type: 'switch', label: t('events.allowReferrals') },
      ]}
      submitLabel={draft ? t('events.publish') : t('common.save')}
      onSubmit={(v) => save(v, true)}
      secondary={draft ? [{ title: t('events.saveDraft'), icon: 'download', testID: 'btn-draft', onPress: async (v) => { await save(v, false); } }] : undefined}
    />
  );
}
