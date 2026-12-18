import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { addDays, addMinutes, format, parse } from 'date-fns';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PlaceField, type Place } from '@/components/form/PlaceField';
import { WhenField } from '@/components/form/WhenField';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { FieldShell } from '@/components/ui/FieldShell';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { ChipSelect } from '@/features/onboarding/ChipSelect';
import { useInterests } from '@/features/onboarding/api';
import { optionsFor, toggle } from '@/features/onboarding/model';
import { categoryIcon } from '@/features/tabletalk/model';
import { triggerBroadcastWorker } from '@/features/tabletalk/push';
import { haptics } from '@/lib/haptics';
import { call, errorText, refresh, useRpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { MAX_KM, sliderMax, toKm, useUnits } from '@/lib/units';
import { t } from '@/i18n';

type CategoryRow = { id: string; slug: string; name: string };
type Named = { id: string; name: string };
type Errors = Record<string, string | undefined>;

const parseTime = (value: string) => parse(value, 'HH:mm', new Date());

export default function NewTableTalk() {
  const router = useRouter();
  const units = useUnits((s) => s.units);
  const maxRadius = sliderMax(units);

  const categories = useQuery({
    queryKey: ['categories', 'table_talk', 'full'],
    staleTime: 3_600_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id,slug,name')
        .eq('kind', 'table_talk')
        .order('position');
      if (error) throw new Error(error.message);
      return (data ?? []) as CategoryRow[];
    },
  });
  const tribes = useRpc<{ mine: Named[] }>('tribes_home', { p_search: '' });
  const communities = useRpc<(Named & { joined: boolean })[]>('communities_list', { p_search: '' });
  const interests = useInterests();

  const now = useMemo(() => new Date(), []);
  const defaultFrom = format(addMinutes(now, 15), 'HH:mm');
  const defaultUntil = format(addMinutes(now, 75), 'HH:mm');

  const [categoryId, setCategoryId] = useState('');
  const [venueName, setVenueName] = useState('');
  const [place, setPlace] = useState<Place>(null);
  const [fromTime, setFromTime] = useState(defaultFrom);
  const [untilTime, setUntilTime] = useState(defaultUntil);
  const [expiresTime, setExpiresTime] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<string[]>(['friends']);
  const [radius, setRadius] = useState('5');
  const [tribeIds, setTribeIds] = useState<string[]>([]);
  const [communityIds, setCommunityIds] = useState<string[]>([]);
  const [interestIds, setInterestIds] = useState<string[]>([]);
  const [capacity, setCapacity] = useState('');
  const [approvalRequired, setApprovalRequired] = useState(false);

  const [errors, setErrors] = useState<Errors>({});
  const [errorSignal, setErrorSignal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [estimatedReach, setEstimatedReach] = useState<number | null>(null);
  const [estimating, setEstimating] = useState(false);

  useEffect(() => {
    if (!categoryId && categories.data?.length) {
      setCategoryId(categories.data[0]!.id);
    }
  }, [categories.data, categoryId]);

  const joinedCommunities = useMemo(
    () => (communities.data ?? []).filter((c) => c.joined).map((c) => ({ value: c.id, label: c.name })),
    [communities.data],
  );
  const myTribes = useMemo(
    () => (tribes.data?.mine ?? []).map((x) => ({ value: x.id, label: x.name })),
    [tribes.data?.mine],
  );
  const interestOptions = useMemo(
    () => (interests.data ?? []).map((x) => ({ value: x.id, label: x.name })),
    [interests.data],
  );
  const audienceOptions = useMemo(
    () => optionsFor('audience', ['all', 'nearby', 'friends', 'tribe', 'community', 'interest']),
    [],
  );

  const buildAudiences = () => [
    ...(audience.includes('all') ? [{ kind: 'all' }] : []),
    ...(audience.includes('friends') ? [{ kind: 'friends' }] : []),
    ...(audience.includes('nearby') ? [{ kind: 'nearby', radius_km: Math.min(MAX_KM, toKm(Number(radius) || 5, units)) }] : []),
    ...(audience.includes('tribe') ? tribeIds.map((ref_id) => ({ kind: 'tribe', ref_id })) : []),
    ...(audience.includes('community') ? communityIds.map((ref_id) => ({ kind: 'community', ref_id })) : []),
    ...(audience.includes('interest') ? interestIds.map((ref_id) => ({ kind: 'interest', ref_id })) : []),
  ];

  const computeTimes = () => {
    const base = new Date();
    const start = fromTime ? parseTime(fromTime) : addMinutes(base, 15);
    let end = untilTime ? parseTime(untilTime) : addMinutes(start, 60);
    if (end <= start) end = addDays(end, 1);

    let expires = expiresTime ? parseTime(expiresTime) : end;
    if (expiresTime && expires <= start) expires = addDays(expires, 1);

    return { start, end, expires };
  };

  const buildPayload = () => {
    const { start, end, expires } = computeTimes();
    return {
      category_id: categoryId,
      venue_name: venueName.trim(),
      latitude: place?.latitude,
      longitude: place?.longitude,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      expires_at: expires.toISOString(),
      message: message.trim(),
      audiences: buildAudiences(),
      capacity: capacity.trim() ? Number(capacity) : null,
      approval_required: approvalRequired,
    };
  };

  useEffect(() => {
    const aud = [
      ...(audience.includes('all') ? [{ kind: 'all' }] : []),
      ...(audience.includes('friends') ? [{ kind: 'friends' }] : []),
      ...(audience.includes('nearby') ? [{ kind: 'nearby', radius_km: Math.min(MAX_KM, toKm(Number(radius) || 5, units)) }] : []),
      ...(audience.includes('tribe') ? tribeIds.map((ref_id) => ({ kind: 'tribe', ref_id })) : []),
      ...(audience.includes('community') ? communityIds.map((ref_id) => ({ kind: 'community', ref_id })) : []),
      ...(audience.includes('interest') ? interestIds.map((ref_id) => ({ kind: 'interest', ref_id })) : []),
    ];
    if (!place || !aud.length) {
      setEstimatedReach(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setEstimating(true);
      void call<number>('table_talk_reach', {
        p: { audiences: aud, latitude: place.latitude, longitude: place.longitude },
      }).then((r) => {
        if (!active) return;
        setEstimating(false);
        if (r.ok) setEstimatedReach(r.data);
      });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [place, audience, radius, tribeIds, communityIds, interestIds, units]);

  const clearError = (field: string) => setErrors((prev) => ({ ...prev, [field]: undefined }));

  const validateForm = (): Errors => {
    const found: Errors = {};
    if (!categoryId) found.category_id = t('forms.required');
    if (!venueName.trim()) found.venue_name = t('forms.required');
    else if (venueName.trim().length > 120) found.venue_name = t('forms.tooLong', { n: 120 });
    if (!place) found.place = t('forms.required');
    if (!fromTime) found.from = t('forms.required');
    if (!untilTime) found.until = t('forms.required');

    const { start, end, expires } = computeTimes();
    const effectiveStart = Math.max(start.getTime(), Date.now());
    if (end.getTime() <= effectiveStart || end.getTime() > Date.now() + 24 * 3_600_000) {
      found.until = t('talk.invalidEnd');
    }
    if (expiresTime && (expires.getTime() <= effectiveStart || expires.getTime() > end.getTime())) {
      found.expires_at = t('talk.invalidExpiry');
    }

    if (!message.trim()) found.message = t('forms.required');
    else if (message.length > 160) found.message = t('forms.tooLong', { n: 160 });

    if (!audience.length) found.audience = t('forms.required');
    if (audience.includes('nearby')) {
      const rNum = Number(radius);
      if (!Number.isFinite(rNum) || rNum < 1 || rNum > maxRadius) {
        found.radius = t('forms.range', { min: 1, max: maxRadius });
      }
    }
    if (audience.includes('tribe') && !tribeIds.length) found.tribe_ids = t('forms.required');
    if (audience.includes('community') && !communityIds.length) found.community_ids = t('forms.required');
    if (audience.includes('interest') && !interestIds.length) found.interest_ids = t('forms.required');

    if (capacity.trim()) {
      const cNum = Number(capacity);
      if (!Number.isInteger(cNum) || cNum < 1 || cNum > 100) {
        found.capacity = t('forms.range', { min: 1, max: 100 });
      }
    }
    return found;
  };

  const fail = (next: Errors) => {
    setErrors(next);
    haptics.warning();
    setErrorSignal((n) => n + 1);
  };

  const submit = async () => {
    const found = validateForm();
    if (Object.values(found).some(Boolean)) return fail(found);
    setBusy(true);
    const r = await call<string>('broadcast_table_talk', { p: buildPayload() });
    setBusy(false);
    if (!r.ok) {
      if (r.field) fail({ [r.field]: r.message });
      else toast.error(r.message);
      return;
    }
    haptics.success();
    triggerBroadcastWorker(r.data);
    await refresh('table_talks_feed', 'table_talk_dashboard');
    router.replace({ pathname: '/(main)/table-talk/[id]', params: { id: r.data } } as never);
  };

  const estimateNow = async () => {
    if (!place) {
      fail({ place: t('forms.required') });
      return;
    }
    const aud = buildAudiences();
    if (!aud.length) {
      fail({ audience: t('forms.required') });
      return;
    }
    setEstimating(true);
    const r = await call<number>('table_talk_reach', {
      p: { audiences: aud, latitude: place.latitude, longitude: place.longitude },
    });
    setEstimating(false);
    if (r.ok) {
      setEstimatedReach(r.data);
      toast.success(t('talk.reach', { n: r.data }));
    } else {
      toast.error(r.message);
    }
  };

  return (
    <Screen title={t('talk.create')} errorSignal={errorSignal} testID="screen-table-talk-new">
      <StateView
        loading={categories.isPending}
        error={categories.error}
        onRetry={() => void categories.refetch()}
        skeleton={<SkeletonList count={4} />}
      >
        <FieldShell
          label={t('common.required', { label: t('talk.categoryPrompt') })}
          error={errors.category_id}
          testID="field-category_id"
        >
          <View style={styles.chips}>
            {(categories.data ?? []).map((c) => (
              <Chip
                key={c.id}
                testID={`category-${c.slug}`}
                label={c.name}
                selected={categoryId === c.id}
                onPress={() => {
                  setCategoryId(c.id);
                  clearError('category_id');
                }}
              />
            ))}
          </View>
        </FieldShell>

        <TextField
          testID="field-venue_name"
          icon={categoryIcon(categories.data?.find((c) => c.id === categoryId)?.slug)}
          label={t('common.required', { label: t('talk.venueLabel') })}
          placeholder={t('talk.venuePlaceholder')}
          maxLength={120}
          value={venueName}
          onChangeValue={(v) => {
            setVenueName(v);
            clearError('venue_name');
          }}
          error={errors.venue_name}
        />

        <PlaceField
          testID="field-place"
          label={t('common.required', { label: t('talk.pinLocation') })}
          value={place}
          onChangeValue={(v) => {
            setPlace(v);
            clearError('place');
          }}
          error={errors.place}
        />

        <View style={styles.row}>
          <View style={styles.half}>
            <WhenField
              testID="field-from"
              mode="time"
              label={t('common.required', { label: t('talk.from') })}
              value={fromTime}
              onChangeValue={(v) => {
                setFromTime(v);
                clearError('from');
                clearError('until');
              }}
              error={errors.from}
            />
          </View>
          <View style={styles.half}>
            <WhenField
              testID="field-until"
              mode="time"
              label={t('common.required', { label: t('talk.until') })}
              value={untilTime}
              onChangeValue={(v) => {
                setUntilTime(v);
                clearError('until');
                clearError('expires_at');
              }}
              error={errors.until}
            />
          </View>
        </View>

        <WhenField
          testID="field-expires_at"
          mode="time"
          label={t('common.optional', { label: t('talk.expiresAt') })}
          placeholder={t('talk.expiresDefault')}
          value={expiresTime}
          onChangeValue={(v) => {
            setExpiresTime(v);
            clearError('expires_at');
          }}
          error={errors.expires_at}
        />

        <TextArea
          testID="field-message"
          icon="edit"
          label={t('common.required', { label: t('talk.saySomething') })}
          placeholder={t('talk.messagePlaceholder')}
          maxLength={160}
          minLines={3}
          value={message}
          onChangeValue={(v) => {
            setMessage(v);
            clearError('message');
          }}
          error={errors.message}
        />

        <ChipSelect
          testID="field-audience"
          label={t('common.required', { label: t('talk.audience') })}
          options={audienceOptions}
          value={audience}
          onChange={(v) => {
            setAudience(v);
            clearError('audience');
          }}
          error={errors.audience}
        />

        {audience.includes('nearby') ? (
          <TextField
            testID="field-radius"
            icon="map"
            label={t('common.required', { label: t(`talk.radius.${units}`) })}
            placeholder="5"
            keyboardType="number-pad"
            maxLength={3}
            value={radius}
            onChangeValue={(v) => {
              setRadius(v.replace(/[^0-9]/g, ''));
              clearError('radius');
            }}
            error={errors.radius}
          />
        ) : null}

        {audience.includes('tribe') ? (
          myTribes.length ? (
            <ChipSelect
              testID="field-tribe_ids"
              label={t('common.required', { label: t('events.shareWith') })}
              options={myTribes}
              value={tribeIds}
              onChange={(v) => {
                setTribeIds(v);
                clearError('tribe_ids');
              }}
              error={errors.tribe_ids}
            />
          ) : (
            <Banner tone="warning" message={t('talk.noTribes')} />
          )
        ) : null}

        {audience.includes('community') ? (
          joinedCommunities.length ? (
            <ChipSelect
              testID="field-community_ids"
              label={t('common.required', { label: t('options.audience.community') })}
              options={joinedCommunities}
              value={communityIds}
              onChange={(v) => {
                setCommunityIds(v);
                clearError('community_ids');
              }}
              error={errors.community_ids}
            />
          ) : (
            <Banner tone="warning" message={t('talk.noCommunities')} />
          )
        ) : null}

        {audience.includes('interest') ? (
          <ChipGroup
            testID="field-interest_ids"
            label={t('common.required', { label: t('options.audience.interest') })}
            options={interestOptions}
            value={interestIds}
            onChangeValue={(v) => {
              setInterestIds(v);
              clearError('interest_ids');
            }}
            max={10}
            searchable
            error={errors.interest_ids}
          />
        ) : null}

        {estimatedReach !== null ? (
          <Banner tone="info" message={t('talk.reach', { n: estimatedReach })} testID="reach-preview" />
        ) : null}

        <TextField
          testID="field-capacity"
          icon="users"
          label={t('common.optional', { label: t('talk.maxPeople') })}
          placeholder={t('talk.capacityPlaceholder')}
          keyboardType="number-pad"
          maxLength={3}
          value={capacity}
          onChangeValue={(v) => {
            setCapacity(v.replace(/[^0-9]/g, ''));
            clearError('capacity');
          }}
          error={errors.capacity}
        />

        <Switch
          testID="field-approval_required"
          label={t('talk.approval')}
          value={approvalRequired}
          onChange={setApprovalRequired}
        />

        <Button
          testID="btn-submit"
          title={t('talk.broadcast')}
          leadingIcon="zap"
          loading={busy}
          onPress={() => void submit()}
        />

        <Button
          testID="btn-estimate"
          title={t('talk.estimate')}
          leadingIcon="users"
          variant="secondary"
          loading={estimating}
          onPress={() => void estimateNow()}
        />
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
});
