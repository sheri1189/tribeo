import React, { useState } from 'react';
import * as Location from 'expo-location';
import { OnboardingLayout, useStepNav } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, useCities, useCountries, type MyOnboarding } from '@/features/onboarding/api';
import { nearestCity } from '@/features/onboarding/model';
import { useDraft } from '@/features/onboarding/useDraft';
import { useRegisterSubmit, useStepSubmit, type StepApi } from '@/features/onboarding/useStepSubmit';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { MapPicker } from '@/components/ui/MapPicker';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { haptics } from '@/lib/haptics';
import { openAppSettings } from '@/lib/permissions';
import { DistanceSlider } from '@/components/DistanceSlider';
import { t } from '@/i18n';

type Values = { country_code: string; city_id: string; area: string; address: string; latitude: number | null; longitude: number | null; distance: number };
type Errors = Partial<Record<'country_code' | 'city_id' | 'area' | 'address', string>>;

const initial = ({ location: l, preferences }: MyOnboarding): Values => ({
  country_code: l?.country_code ?? '', city_id: l?.city_id ?? '', area: l?.area ?? '', address: l?.address ?? '',
  latitude: l?.latitude ?? null, longitude: l?.longitude ?? null, distance: preferences.max_distance_km,
});

function Form({ values, setValues, errors }: { values: Values; setValues: (fn: (v: Values) => Values) => void; errors: Errors }) {
  const countries = useCountries();
  const cities = useCities();
  const [gps, setGps] = useState<'idle' | 'busy' | 'denied' | 'failed'>('idle');
  const [mapOpen, setMapOpen] = useState(false);
  const set = (patch: Partial<Values>) => setValues((v) => ({ ...v, ...patch }));
  // The private address and exact coordinates are deliberately not kept in the on-device draft.
  useDraft(
    'location',
    { country_code: values.country_code, city_id: values.city_id, area: values.area, distance: values.distance },
    (d) => set(d),
  );

  const locate = async () => {
    setGps('busy');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setGps('denied');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const near = nearestCity(cities.data ?? [], coords.latitude, coords.longitude);
      set({ latitude: coords.latitude, longitude: coords.longitude, ...(near && !values.city_id ? { city_id: near.id, country_code: near.country_code } : null) });
      haptics.success();
      setGps('idle');
    } catch {
      setGps('failed');
    }
  };

  const cityOptions = (cities.data ?? []).filter((c) => c.country_code === values.country_code).map((c) => ({ value: c.id, label: c.name }));
  const selectedCity = (cities.data ?? []).find((c) => c.id === values.city_id);
  const mapInitial =
    values.latitude !== null && values.longitude !== null
      ? { latitude: values.latitude, longitude: values.longitude }
      : selectedCity
        ? { latitude: selectedCity.latitude, longitude: selectedCity.longitude }
        : null;

  return (
    <>
      <Button title={t('onboarding.location.useCurrent')} leadingIcon="directions" variant="secondary" loading={gps === 'busy'} onPress={() => void locate()} testID="btn-location" />
      <Button title={t('onboarding.location.pinTitle')} leadingIcon="map" variant="secondary" onPress={() => setMapOpen(true)} testID="btn-map-pin" />
      {values.latitude !== null ? (
        <>
          <Banner tone="success" message={t('onboarding.location.saved')} />
          <Button title={t('onboarding.location.clear')} leadingIcon="close" variant="ghost" size="sm" onPress={() => set({ latitude: null, longitude: null })} />
        </>
      ) : null}
      {gps === 'denied' ? (
        <>
          <Banner tone="warning" message={t('onboarding.location.denied')} />
          <Button title={t('voice.openSettings')} leadingIcon="settings" variant="ghost" size="sm" onPress={() => void openAppSettings()} />
        </>
      ) : null}
      {gps === 'failed' ? <Banner tone="warning" message={t('onboarding.location.failed')} /> : null}
      {countries.isError || cities.isError ? (
        <>
          <Banner tone="error" message={t('common.genericError')} />
          <Button title={t('common.retry')} leadingIcon="retry" variant="secondary" size="sm" onPress={() => void Promise.all([countries.refetch(), cities.refetch()])} />
        </>
      ) : null}

      <SelectField
        testID="field-country"
        icon="globe"
        label={t('common.required', { label: t('forms.country.label') })}
        placeholder={t('forms.country.placeholder')}
        searchPlaceholder={t('forms.country.placeholder')}
        options={(countries.data ?? []).map((c) => ({ value: c.code, label: c.name }))}
        value={values.country_code}
        onChangeValue={(country_code) => country_code !== values.country_code && set({ country_code, city_id: '' })}
        error={errors.country_code}
      />
      <SelectField
        testID="field-city"
        label={t('common.required', { label: t('forms.city.label') })}
        placeholder={t('forms.city.placeholder')}
        searchPlaceholder={t('forms.city.placeholder')}
        helper={values.country_code ? undefined : t('forms.city.helper')}
        disabled={!values.country_code}
        options={cityOptions}
        value={values.city_id}
        onChangeValue={(city_id) => set({ city_id })}
        error={errors.city_id}
      />
      <TextField testID="field-area" icon="map" label={t('common.optional', { label: t('forms.area.label') })} placeholder={t('forms.area.placeholder')} maxLength={80} value={values.area} onChangeValue={(area) => set({ area })} error={errors.area} />
      <TextField testID="field-address" icon="password" label={t('common.optional', { label: t('forms.address.label') })} placeholder={t('forms.address.placeholder')} helper={t('forms.address.helper')} maxLength={200} value={values.address} onChangeValue={(address) => set({ address })} error={errors.address} />
      <DistanceSlider label={t('forms.distance.label')} helper={t('forms.distance.helper')} km={values.distance} onChange={(distance) => set({ distance })} />
      <MapPicker
        visible={mapOpen}
        initial={mapInitial}
        title={t('onboarding.location.pinTitle')}
        onClose={() => setMapOpen(false)}
        onConfirm={(coords) => {
          const near = nearestCity(cities.data ?? [], coords.latitude, coords.longitude);
          set({
            latitude: coords.latitude,
            longitude: coords.longitude,
            ...(near && !values.city_id ? { city_id: near.id, country_code: near.country_code } : null),
          });
          setMapOpen(false);
        }}
        testID="onboarding-map-picker"
      />
    </>
  );
}

function Step({ data, api }: { data: MyOnboarding; api: StepApi }) {
  const nav = useStepNav('location');
  const [values, setValues] = useState(() => initial(data));
  const [errors, setErrors] = useState<Errors>({});

  const submit = async () => {
    const missing: Errors = {
      ...(values.country_code ? null : { country_code: t('forms.required') }),
      ...(values.city_id ? null : { city_id: t('forms.required') }),
    };
    setErrors(missing);
    if (Object.keys(missing).length) {
      haptics.warning();
      return api.invalid();
    }
    api.setBusy(true);
    const { distance, ...rest } = values;
    const r = await call('save_location', { p: { ...rest, max_distance_km: distance } });
    if (r.ok) {
      await refreshOnboarding();
      nav.next();
    } else if (r.field === 'city_id' || r.field === 'area' || r.field === 'address') {
      setErrors({ [r.field]: r.message });
      api.invalid();
    } else toast.error(r.message);
    api.setBusy(false);
  };
  useRegisterSubmit(api, () => void submit());

  return <Form values={values} setValues={setValues} errors={errors} />;
}

export default function LocationStep() {
  const { busy, errorSignal, api, submit } = useStepSubmit();
  return (
    <OnboardingLayout
      step="location"
      title={t('onboarding.location.title')}
      subtitle={t('onboarding.location.sub')}
      errorSignal={errorSignal}
      footer={() => <Button title={t('common.next')} trailingIcon="chevronRight" loading={busy} onPress={submit} testID="btn-submit" />}
    >
      {(data) => <Step data={data} api={api} />}
    </OnboardingLayout>
  );
}
