import React from 'react';
import { useRouter } from 'expo-router';
import { addDays, addHours, addMinutes, format, parse } from 'date-fns';
import { FormScreen } from '@/components/form/FormScreen';
import type { Values } from '@/components/form/SchemaForm';
import { toast } from '@/components/ui/Toast';
import { optionsFor } from '@/features/onboarding/model';
import { useInterests } from '@/features/onboarding/api';
import { useCategories } from '@/lib/categories';
import { call, errorText, refresh, useRpc } from '@/lib/rpc';
import { toKm, useUnits } from '@/lib/units';
import { t } from '@/i18n';

type Named = { id: string; name: string };

const at = (time: unknown) => parse(String(time), 'HH:mm', new Date());

export default function NewTableTalk() {
  const router = useRouter();
  const units = useUnits();
  const categories = useCategories('table_talk');
  const tribes = useRpc<{ mine: Named[] }>('tribes_home', { p_search: '' });
  const communities = useRpc<(Named & { joined: boolean })[]>('communities_list', { p_search: '' });
  const interests = useInterests();
  const has = (v: Values, kind: string) => (v.audience as string[] | undefined)?.includes(kind) ?? false;

  const payload = (v: Values) => {
    const place = v.place as { latitude: number; longitude: number } | null;
    const start = v.from ? at(v.from) : new Date();
    let end = v.until ? at(v.until) : addHours(start, 1);
    if (end <= start) end = addDays(end, 1);
    const picked = (v.audience as string[] | undefined) ?? [];
    const refs = (kind: string, ids: unknown) => (picked.includes(kind) ? ((ids as string[] | undefined) ?? []).map((ref_id) => ({ kind, ref_id })) : []);
    return {
      ...v, starts_at: start.toISOString(), ends_at: end.toISOString(), latitude: place?.latitude, longitude: place?.longitude,
      audiences: [
        ...(picked.includes('all') ? [{ kind: 'all' }] : []),
        ...(picked.includes('friends') ? [{ kind: 'friends' }] : []),
        ...(picked.includes('nearby') ? [{ kind: 'nearby', radius_km: Math.round(toKm(Number(v.radius) || 5, units)) }] : []),
        ...refs('tribe', v.tribe_ids), ...refs('community', v.community_ids), ...refs('interest', v.interest_ids),
      ],
    };
  };

  return (
    <FormScreen
      title={t('talk.create')}
      initial={{ from: format(addMinutes(new Date(), 15), 'HH:mm'), until: format(addMinutes(new Date(), 75), 'HH:mm'), audience: ['friends'], radius: '5' }}
      fields={[
        { name: 'category_id', type: 'select', label: t('tribes.category'), options: categories, required: true },
        { name: 'venue_name', label: t('events.venue'), placeholder: 'Blue Door Coffee', required: true, max: 120, icon: 'cafe' },
        { name: 'place', type: 'place', label: t('events.place'), required: true },
        { name: 'from', type: 'time', label: t('talk.from'), required: true },
        { name: 'until', type: 'time', label: t('talk.until'), required: true },
        { name: 'message', type: 'area', label: t('talk.message'), placeholder: t('talk.messagePlaceholder'), required: true, max: 160 },
        { name: 'audience', type: 'chips', label: t('talk.audience'), required: true, options: optionsFor('audience', ['all', 'nearby', 'friends', 'tribe', 'community', 'interest']) },
        { name: 'radius', type: 'number', label: t(`talk.radius.${units}`), min: 1, max: 60, icon: 'map', visible: (v) => has(v, 'nearby') },
        { name: 'tribe_ids', type: 'chips', label: t('events.shareWith'), options: (tribes.data?.mine ?? []).map((x) => ({ value: x.id, label: x.name })), visible: (v) => has(v, 'tribe') },
        { name: 'community_ids', type: 'chips', label: t('options.audience.community'), options: (communities.data ?? []).filter((x) => x.joined).map((x) => ({ value: x.id, label: x.name })), visible: (v) => has(v, 'community') },
        { name: 'interest_ids', type: 'chips', label: t('options.audience.interest'), options: (interests.data ?? []).map((x) => ({ value: x.id, label: x.name })), visible: (v) => has(v, 'interest') },
        { name: 'capacity', type: 'number', label: t('talk.capacity'), min: 1, max: 100, icon: 'users' },
        { name: 'approval_required', type: 'switch', label: t('talk.approval') },
      ]}
      secondary={[{
        title: t('talk.estimate'), icon: 'users', testID: 'btn-estimate',
        onPress: async (v) => {
          const r = await call<number>('table_talk_reach', { p: payload(v) });
          if (r.ok) toast.success(t('talk.reach', { n: r.data }));
          else toast.error(errorText(r));
        },
      }]}
      submitLabel={t('talk.broadcast')}
      onSubmit={async (v) => {
        const r = await call<string>('broadcast_table_talk', { p: payload(v) });
        if (r.ok) {
          await refresh('table_talks_feed', 'table_talk_dashboard');
          router.replace({ pathname: '/(main)/table-talk/[id]', params: { id: r.data } } as never);
        }
        return r;
      }}
    />
  );
}
