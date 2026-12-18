import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OnboardingLayout, useStepNav } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, type MyOnboarding } from '@/features/onboarding/api';
import { AvailabilityGrid } from '@/features/onboarding/AvailabilityGrid';
import { ChipSelect } from '@/features/onboarding/ChipSelect';
import {
  ACTIVITIES, HABITS, INDOOR, LANGUAGE_CODES, MEETUPS, PROFICIENCY, WEEKEND, WORK, optionsFor, type Availability, type Proficiency,
} from '@/features/onboarding/model';
import { useDraft } from '@/features/onboarding/useDraft';
import { useRegisterSubmit, useStepSubmit, type StepApi } from '@/features/onboarding/useStepSubmit';
import { Button } from '@/components/ui/Button';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { FieldShell } from '@/components/ui/FieldShell';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Slider } from '@/components/ui/Slider';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { haptics } from '@/lib/haptics';
import { t } from '@/i18n';

type Values = {
  activities: string[]; indoor_outdoor: string; weekend: string[]; weekend_text: string; meetup_types: string[]; availability: Availability;
  professional: string[]; professional_text: string; social_energy: number; smoking: string; drinking: string;
  languages: { code: string; proficiency: Proficiency }[];
};

const initial = ({ lifestyle: l, languages }: MyOnboarding): Values => ({
  activities: l?.activities ?? [], indoor_outdoor: l?.indoor_outdoor ?? 'both', weekend: l?.weekend ?? [], weekend_text: l?.weekend_text ?? '',
  meetup_types: l?.meetup_types ?? [], availability: l?.availability ?? {}, professional: l?.professional ?? [],
  professional_text: l?.professional_text ?? '', social_energy: l?.social_energy ?? 50, smoking: l?.smoking ?? '', drinking: l?.drinking ?? '',
  languages,
});

function Step({ data, api }: { data: MyOnboarding; api: StepApi }) {
  const nav = useStepNav('lifestyle');
  const [values, setValues] = useState(() => initial(data));
  const [error, setError] = useState<string>();
  const set = (patch: Partial<Values>) => setValues((v) => ({ ...v, ...patch }));
  const clearDraft = useDraft('lifestyle', values, setValues);
  const codes = values.languages.map((l) => l.code);

  useRegisterSubmit(api, async () => {
    if (!values.languages.length) {
      setError(t('errors.required'));
      haptics.warning();
      return api.invalid();
    }
    api.setBusy(true);
    const r = await call('save_lifestyle', { p: values });
    if (r.ok) {
      await clearDraft();
      await refreshOnboarding();
      nav.next();
    } else toast.error(r.message);
    api.setBusy(false);
  });

  const habit = (key: 'smoking' | 'drinking') => (
    <SelectField
      testID={`field-${key}`}
      searchable={false}
      icon="info"
      label={t('common.optional', { label: t(`forms.${key}.label`) })}
      placeholder={t('forms.relationship.placeholder')}
      options={optionsFor('habit', HABITS)}
      value={values[key]}
      onChangeValue={(v) => set({ [key]: v })}
    />
  );

  return (
    <>
      <ChipGroup
        testID="languages"
        label={t('common.required', { label: t('forms.languages.label') })}
        options={optionsFor('language', LANGUAGE_CODES)}
        value={codes}
        max={8}
        searchable
        searchPlaceholder={t('forms.languages.placeholder')}
        error={values.languages.length ? undefined : error}
        onChangeValue={(next) => set({ languages: next.slice(0, 8).map((code) => values.languages.find((l) => l.code === code) ?? { code, proficiency: 'fluent' }) })}
      />
      {values.languages.map((l) => (
        <View key={l.code} style={styles.language}>
          <Text variant="bodySmall">{t(`options.language.${l.code}`)}</Text>
          <SegmentedControl
            testID={`proficiency-${l.code}`}
            segments={optionsFor('proficiency', PROFICIENCY) as { value: Proficiency; label: string }[]}
            value={l.proficiency}
            onChange={(proficiency) => set({ languages: values.languages.map((x) => (x.code === l.code ? { ...x, proficiency } : x)) })}
          />
        </View>
      ))}
      <ChipSelect testID="activities" label={t('forms.activities.label')} options={optionsFor('activity', ACTIVITIES)} value={values.activities} onChange={(activities) => set({ activities })} />
      <FieldShell label={t('forms.indoorOutdoor.label')}>
        <SegmentedControl testID="indoor" segments={optionsFor('indoor', INDOOR)} value={values.indoor_outdoor} onChange={(indoor_outdoor) => set({ indoor_outdoor })} />
      </FieldShell>
      <ChipSelect testID="weekend" label={t('forms.weekend.label')} options={optionsFor('weekend', WEEKEND)} value={values.weekend} onChange={(weekend) => set({ weekend })} />
      <TextField testID="field-weekend-text" icon="edit" placeholder={t('forms.weekend.placeholder')} maxLength={120} value={values.weekend_text} onChangeValue={(weekend_text) => set({ weekend_text })} />
      <ChipSelect testID="meetups" label={t('forms.meetups.label')} options={optionsFor('meetup', MEETUPS)} value={values.meetup_types} onChange={(meetup_types) => set({ meetup_types })} />
      <AvailabilityGrid label={t('forms.availability.label')} value={values.availability} onChange={(availability) => set({ availability })} />
      <ChipSelect testID="work" label={t('forms.professional.label')} options={optionsFor('work', WORK)} value={values.professional} onChange={(professional) => set({ professional })} />
      <TextField testID="field-professional-text" icon="card" placeholder={t('forms.professional.placeholder')} maxLength={120} value={values.professional_text} onChangeValue={(professional_text) => set({ professional_text })} />
      <Slider testID="slider-vibe" label={t('forms.vibe.label')} min={0} max={100} step={5} minLabel={t('forms.vibe.quiet')} maxLabel={t('forms.vibe.lively')} value={[values.social_energy]} onChange={(v) => set({ social_energy: v[0] as number })}
        format={(v) => ((v[0] as number) < 50 ? t('forms.vibe.quiet') : (v[0] as number) > 50 ? t('forms.vibe.lively') : t('options.indoor.both'))} />
      {habit('smoking')}
      {habit('drinking')}
    </>
  );
}

export default function Lifestyle() {
  const { busy, errorSignal, api, submit } = useStepSubmit();
  return (
    <OnboardingLayout
      step="lifestyle"
      title={t('onboarding.lifestyle.title')}
      subtitle={t('onboarding.lifestyle.sub')}
      errorSignal={errorSignal}
      footer={() => <Button title={t('common.next')} trailingIcon="chevronRight" loading={busy} onPress={submit} testID="btn-submit" />}
    >
      {(data) => <Step data={data} api={api} />}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({ language: { gap: 6 } });
