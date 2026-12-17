import React, { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { FormScreen } from '@/components/form/FormScreen';
import type { Field, Values } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { SkeletonList } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { fromFilters, toFilters } from '@/features/discover/model';
import { useFilters } from '@/features/discover/useDeck';
import { useCities, useCountries, useInterests } from '@/features/onboarding/api';
import { ACTIVITIES, DAYS, LANGUAGE_CODES, optionsFor } from '@/features/onboarding/model';
import { call } from '@/lib/rpc';
import { sliderMax, useUnits } from '@/lib/units';
import { t } from '@/i18n';

export default function Filters() {
  const router = useRouter();
  const units = useUnits((s) => s.units);
  const { filters, setFilters } = useFilters();
  const countries = useCountries();
  const cities = useCities();
  const interests = useInterests();

  const fields = useMemo<Field[]>(() => {
    const any = { value: '', label: t('filters.any') };
    return [
      { name: 'age_min', type: 'number', label: t('filters.ageMin'), placeholder: '18', min: 18, max: 120, icon: 'birthday' },
      { name: 'age_max', type: 'number', label: t('filters.ageMax'), placeholder: '40', min: 18, max: 120, icon: 'birthday' },
      { name: 'distance', type: 'number', label: t('filters.distance', { unit: t(`units.${units}Short`) }), placeholder: '25', min: 1, max: sliderMax(units), icon: 'directions' },
      { name: 'country_code', type: 'select', label: t('forms.country.label'), options: [any, ...(countries.data ?? []).map((c) => ({ value: c.code, label: c.name }))] },
      {
        name: 'city_id', type: 'select', label: t('forms.city.label'), icon: 'city',
        options: (v: Values) => [any, ...(cities.data ?? []).filter((c) => !v.country_code || c.country_code === v.country_code).map((c) => ({ value: c.id, label: c.name }))],
      },
      { name: 'gender', type: 'select', label: t('forms.genderPref.label'), icon: 'users', options: optionsFor('genderPref', ['everyone', 'man', 'woman', 'non_binary']) },
      { name: 'interest_ids', type: 'chips', label: t('profile.interests'), options: (interests.data ?? []).map((i) => ({ value: i.id, label: i.name })), max: 10 },
      { name: 'activities', type: 'chips', label: t('profile.activities'), options: optionsFor('activity', ACTIVITIES) },
      { name: 'languages', type: 'chips', label: t('forms.languages.label'), options: optionsFor('language', LANGUAGE_CODES) },
      { name: 'days', type: 'chips', label: t('filters.availability'), options: optionsFor('day', DAYS) },
      { name: 'verified_only', type: 'switch', label: t('filters.verifiedOnly') },
      { name: 'active', type: 'select', label: t('filters.active'), icon: 'time', options: [any, { value: '24', label: t('filters.day') }, { value: '168', label: t('filters.week') }] },
    ];
  }, [units, countries.data, cities.data, interests.data]);

  const title = t('filters.title');
  if (!filters || !countries.data || !cities.data || !interests.data) {
    return (
      <Screen title={title}>
        <SkeletonList />
      </Screen>
    );
  }

  const ageOrder = (v: Values): Record<string, string | undefined> =>
    v.age_min && v.age_max && Number(v.age_min) > Number(v.age_max) ? { age_max: t('filters.ageOrder') } : {};

  return (
    <FormScreen
      title={title}
      fields={fields}
      initial={fromFilters(filters, units)}
      check={ageOrder}
      submitLabel={t('filters.apply')}
      onSubmit={async (v) => {
        setFilters(toFilters(v, units));
        router.back();
      }}
      secondary={[
        {
          title: t('filters.saveDefault'), icon: 'download', testID: 'btn-save-default',
          onPress: async (v) => {
            const next = toFilters(v, units);
            const r = await call('save_discovery_filters', { p: next });
            if (!r.ok) return toast.error(r.message);
            setFilters(next);
            toast.success(t('filters.saved'));
          },
        },
        {
          title: t('filters.clear'), icon: 'close', testID: 'btn-clear',
          onPress: (_v, reset) => {
            reset();
            setFilters({});
          },
        },
      ]}
    />
  );
}
