import React, { useState } from 'react';
import { View } from 'react-native';
import * as Location from 'expo-location';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { FieldShell } from '@/components/ui/FieldShell';
import { MapPicker, fuzzCoords } from '@/components/ui/MapPicker';
import { SelectField } from '@/components/ui/SelectField';
import { useCities } from '@/features/onboarding/api';
import { t } from '@/i18n';

export type Place = { latitude: number; longitude: number; city_id?: string } | null;

export function PlaceField({ label, value, onChangeValue, error, testID }: { label: string; value: Place; onChangeValue: (v: Place) => void; error?: string; testID?: string }) {
  const cities = useCities();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [mapOpen, setMapOpen] = useState(false);

  const locate = async () => {
    setState('busy');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setState('failed');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      onChangeValue(fuzzCoords({ latitude: coords.latitude, longitude: coords.longitude }));
      setState('idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <FieldShell label={label} error={error} testID={testID}>
      <View style={{ gap: 8 }}>
        <Button title={t('map.openPicker')} leadingIcon="map" variant="secondary" size="md" onPress={() => setMapOpen(true)} testID={`${testID}-map`} />
        <Button title={t('onboarding.location.useCurrent')} leadingIcon="directions" variant="secondary" size="md" loading={state === 'busy'} onPress={() => void locate()} testID={`${testID}-gps`} />
        {value && !value.city_id ? (
          <Banner tone="success" message={t('map.pinnedApprox', { lat: value.latitude.toFixed(2), lng: value.longitude.toFixed(2) })} />
        ) : null}
        {state === 'failed' ? <Banner tone="warning" message={t('onboarding.location.denied')} /> : null}
        <SelectField
          testID={`${testID}-city`}
          placeholder={t('forms.place.orCity')}
          searchPlaceholder={t('forms.city.placeholder')}
          options={(cities.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
          value={value?.city_id ?? ''}
          onChangeValue={(id) => {
            const city = cities.data?.find((c) => c.id === id);
            if (city) {
              const approx = fuzzCoords({ latitude: city.latitude, longitude: city.longitude });
              onChangeValue({ ...approx, city_id: city.id });
            }
          }}
        />
      </View>
      <MapPicker
        visible={mapOpen}
        initial={value ? { latitude: value.latitude, longitude: value.longitude } : null}
        title={label}
        onClose={() => setMapOpen(false)}
        onConfirm={(coords) => {
          onChangeValue(fuzzCoords(coords));
          setMapOpen(false);
        }}
        testID={`${testID}-modal`}
      />
    </FieldShell>
  );
}
