import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DistanceSlider } from '@/components/DistanceSlider';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Slider } from '@/components/ui/Slider';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { toFilters } from '@/features/discover/model';
import { useFilters } from '@/features/discover/useDeck';
import { ChipSelect } from '@/features/onboarding/ChipSelect';
import { useCities, useCountries, useInterests } from '@/features/onboarding/api';
import { ACTIVITIES, DAYS, LANGUAGE_CODES, optionsFor } from '@/features/onboarding/model';
import { call } from '@/lib/rpc';
import { MAX_KM, toDisplay, useUnits } from '@/lib/units';
import { t } from '@/i18n';

type FilterDraft = {
  ageRange: [number, number];
  distanceKm: number;
  country_code: string;
  city_id: string;
  gender: string;
  interest_ids: string[];
  hobby: string;
  activities: string[];
  languages: string[];
  days: string[];
  verified_only: boolean;
  recentlyActive: boolean;
  activeHours: '24' | '168';
};

const EMPTY_DRAFT = (): FilterDraft => ({
  ageRange: [18, 65],
  distanceKm: MAX_KM,
  country_code: '',
  city_id: '',
  gender: 'everyone',
  interest_ids: [],
  hobby: '',
  activities: [],
  languages: [],
  days: [],
  verified_only: false,
  recentlyActive: false,
  activeHours: '24',
});

function draftFrom(f: Record<string, unknown>): FilterDraft {
  const hours = Number(f.active_within_hours);
  return {
    ageRange: [Number(f.age_min) || 18, Number(f.age_max) || 65],
    distanceKm: Number(f.max_distance_km) || MAX_KM,
    country_code: typeof f.country_code === 'string' ? f.country_code : '',
    city_id: typeof f.city_id === 'string' ? f.city_id : '',
    gender: typeof f.gender === 'string' && f.gender ? f.gender : 'everyone',
    interest_ids: Array.isArray(f.interest_ids) ? (f.interest_ids as string[]) : [],
    hobby: typeof f.hobby === 'string' ? f.hobby : '',
    activities: Array.isArray(f.activities) ? (f.activities as string[]) : [],
    languages: Array.isArray(f.languages) ? (f.languages as string[]) : [],
    days: Array.isArray(f.days) ? (f.days as string[]) : [],
    verified_only: Boolean(f.verified_only),
    recentlyActive: hours === 24 || hours === 168,
    activeHours: hours === 168 ? '168' : '24',
  };
}

export default function Filters() {
  const { filters } = useFilters();
  return <FiltersForm key={filters ? 'loaded' : 'loading'} />;
}

function FiltersForm() {
  const router = useRouter();
  const units = useUnits((s) => s.units);
  const { filters, setFilters } = useFilters();
  const countries = useCountries();
  const cities = useCities();
  const interests = useInterests();

  const [draft, setDraft] = useState<FilterDraft>(() => draftFrom(filters ?? {}));
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<FilterDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const anyOption = useMemo(() => ({ value: '', label: t('filters.any') }), []);
  const countryOptions = useMemo(
    () => [anyOption, ...(countries.data ?? []).map((c) => ({ value: c.code, label: c.name }))],
    [anyOption, countries.data],
  );
  const cityOptions = useMemo(
    () => [
      anyOption,
      ...(cities.data ?? [])
        .filter((c) => !draft.country_code || c.country_code === draft.country_code)
        .map((c) => ({ value: c.id, label: c.name })),
    ],
    [anyOption, cities.data, draft.country_code],
  );
  const interestOptions = useMemo(
    () => (interests.data ?? []).map((i) => ({ value: i.id, label: i.name })),
    [interests.data],
  );

  const buildServerFilters = (): Record<string, unknown> =>
    toFilters(
      {
        age_min: draft.ageRange[0] === 18 ? '' : String(draft.ageRange[0]),
        age_max: draft.ageRange[1] === 65 ? '' : String(draft.ageRange[1]),
        distance: draft.distanceKm === MAX_KM ? '' : String(toDisplay(draft.distanceKm, units)),
        country_code: draft.country_code,
        city_id: draft.city_id,
        gender: draft.gender === 'everyone' ? '' : draft.gender,
        interest_ids: draft.interest_ids,
        hobby: draft.hobby,
        activities: draft.activities,
        languages: draft.languages,
        days: draft.days,
        verified_only: draft.verified_only,
        active: draft.recentlyActive ? draft.activeHours : '',
      },
      units,
    );

  const apply = () => {
    setFilters(buildServerFilters());
    router.back();
  };

  const saveDefault = async () => {
    const next = buildServerFilters();
    setSaving(true);
    const r = await call('save_discovery_filters', { p: next });
    setSaving(false);
    if (!r.ok) return toast.error(r.message);
    setFilters(next);
    toast.success(t('filters.saved'));
  };

  const clearAll = () => {
    setDraft(EMPTY_DRAFT());
    setFilters({});
  };

  const loading = !filters || countries.isPending || cities.isPending || interests.isPending;
  const error = countries.error ?? cities.error ?? interests.error;

  return (
    <Screen title={t('filters.title')} testID="screen-filters">
      <StateView
        loading={loading}
        error={error}
        onRetry={() => void Promise.all([countries.refetch(), cities.refetch(), interests.refetch()])}
        skeleton={<SkeletonList count={4} />}
      >
        <Slider
          testID="field-age_range"
          label={t('forms.ageRange.label')}
          min={18}
          max={65}
          value={draft.ageRange}
          onChange={(v) => set({ ageRange: [v[0] ?? 18, v[1] ?? 65] })}
        />

        <DistanceSlider
          testID="field-distance"
          label={t('filters.distance', { unit: t(`units.${units}Short`) })}
          helper={t('forms.distance.helper')}
          km={draft.distanceKm}
          onChange={(distanceKm) => set({ distanceKm })}
        />

        <SelectField
          testID="field-country_code"
          icon="globe"
          label={t('forms.country.label')}
          options={countryOptions}
          value={draft.country_code}
          onChangeValue={(country_code) => set({ country_code, city_id: '' })}
        />

        <SelectField
          testID="field-city_id"
          icon="city"
          label={t('forms.city.label')}
          options={cityOptions}
          value={draft.city_id}
          onChangeValue={(city_id) => set({ city_id })}
        />

        <SelectField
          testID="field-gender"
          searchable={false}
          icon="users"
          label={t('forms.genderPref.label')}
          options={optionsFor('genderPref', ['everyone', 'man', 'woman', 'non_binary'])}
          value={draft.gender}
          onChangeValue={(gender) => set({ gender })}
        />

        <ChipGroup
          testID="field-interest_ids"
          label={t('profile.interests')}
          options={interestOptions}
          value={draft.interest_ids}
          onChangeValue={(interest_ids) => set({ interest_ids })}
          max={10}
          searchable
        />

        <TextField
          testID="field-hobby"
          icon="sparkles"
          label={t('filters.hobbies')}
          placeholder={t('filters.hobbiesPlaceholder')}
          maxLength={40}
          clearable
          value={draft.hobby}
          onChangeValue={(hobby) => set({ hobby })}
        />

        <ChipSelect
          testID="field-activities"
          label={t('profile.activities')}
          options={optionsFor('activity', ACTIVITIES)}
          value={draft.activities}
          onChange={(activities) => set({ activities })}
        />

        <ChipGroup
          testID="field-languages"
          label={t('forms.languages.label')}
          options={optionsFor('language', LANGUAGE_CODES)}
          value={draft.languages}
          onChangeValue={(languages) => set({ languages })}
          max={8}
          searchable
          searchPlaceholder={t('forms.languages.placeholder')}
        />

        <ChipSelect
          testID="field-days"
          label={t('filters.availability')}
          options={optionsFor('day', DAYS)}
          value={draft.days}
          onChange={(days) => set({ days })}
        />

        <Switch
          testID="field-verified_only"
          label={t('filters.verifiedOnly')}
          value={draft.verified_only}
          onChange={(verified_only) => set({ verified_only })}
        />

        <Switch
          testID="field-recently_active"
          label={t('filters.active')}
          value={draft.recentlyActive}
          onChange={(recentlyActive) => set({ recentlyActive })}
        />

        {draft.recentlyActive ? (
          <SegmentedControl
            testID="field-active_window"
            segments={[
              { value: '24', label: t('filters.day') },
              { value: '168', label: t('filters.week') },
            ]}
            value={draft.activeHours}
            onChange={(activeHours) => set({ activeHours })}
          />
        ) : null}

        <View style={styles.actions}>
          <Button title={t('filters.apply')} leadingIcon="check" onPress={apply} testID="btn-submit" />
          <Button
            title={t('filters.saveDefault')}
            leadingIcon="download"
            variant="secondary"
            loading={saving}
            onPress={() => void saveDefault()}
            testID="btn-save-default"
          />
          <Button title={t('filters.clear')} leadingIcon="close" variant="ghost" onPress={clearAll} testID="btn-clear" />
        </View>
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 8, paddingTop: 4 },
});
