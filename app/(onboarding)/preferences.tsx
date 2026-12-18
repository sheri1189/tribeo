import React, { useState } from 'react';
import { OnboardingLayout, useStepNav } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, useInterests, type MyOnboarding } from '@/features/onboarding/api';
import { ChipSelect } from '@/features/onboarding/ChipSelect';
import { optionsFor } from '@/features/onboarding/model';
import { useDraft } from '@/features/onboarding/useDraft';
import { useRegisterSubmit, useStepSubmit, type StepApi } from '@/features/onboarding/useStepSubmit';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { Slider } from '@/components/ui/Slider';
import { Switch } from '@/components/ui/Switch';
import { toast } from '@/components/ui/Toast';
import { DistanceSlider } from '@/components/DistanceSlider';
import { t } from '@/i18n';

type Values = MyOnboarding['preferences'];
type Choice = 'show_me' | 'who_can_request' | 'distance_visibility' | 'profile_visibility' | 'who_can_message' | 'who_can_follow' | 'who_can_add_groups';

const CHOICES: { key: Choice; label: string; group: string; values: string[] }[] = [
  { key: 'who_can_request', label: 'forms.requests.label', group: 'audience', values: ['everyone', 'friends_of_friends', 'nobody'] },
  { key: 'distance_visibility', label: 'forms.distanceVisibility.label', group: 'audience', values: ['everyone', 'friends', 'hidden'] },
  { key: 'profile_visibility', label: 'forms.profileVisibility.label', group: 'audience', values: ['everyone', 'friends', 'tribes'] },
  { key: 'who_can_message', label: 'forms.messages.label', group: 'audience', values: ['everyone', 'friends', 'nobody'] },
  { key: 'who_can_follow', label: 'forms.followers.label', group: 'audience', values: ['everyone', 'approval', 'nobody'] },
  { key: 'who_can_add_groups', label: 'forms.addGroups.label', group: 'audience', values: ['everyone', 'friends', 'nobody'] },
];

function Step({ data, api }: { data: MyOnboarding; api: StepApi }) {
  const nav = useStepNav('preferences');
  const interests = useInterests();
  const [values, setValues] = useState(data.preferences);
  const set = (patch: Partial<Values>) => setValues((v) => ({ ...v, ...patch }));
  const clearDraft = useDraft('preferences', values, setValues);
  const mine = (interests.data ?? []).filter((i) => data.interest_ids.includes(i.id)).map((i) => ({ value: i.id, label: i.name }));

  useRegisterSubmit(api, async () => {
    api.setBusy(true);
    const r = await call('save_preferences', { p: values });
    if (r.ok) {
      await clearDraft();
      await refreshOnboarding();
      nav.next();
    } else toast.error(r.message);
    api.setBusy(false);
  });

  const select = (key: Choice, label: string, group: string, list: string[]) => (
    <SelectField key={key} testID={`field-${key}`} searchable={false} icon={key === 'show_me' ? 'users' : 'safety'} label={t(label)} options={optionsFor(group, list)} value={values[key] ?? 'friends'} onChangeValue={(v) => set({ [key]: v })} />
  );

  return (
    <>
      <Slider testID="slider-age" label={t('forms.ageRange.label')} min={18} max={65} value={[values.age_min, values.age_max]} onChange={(v) => set({ age_min: v[0] as number, age_max: v[1] as number })} />
      <DistanceSlider label={t('forms.distance.label')} helper={t('forms.distance.helper')} km={values.max_distance_km} onChange={(max_distance_km) => set({ max_distance_km })} />
      {select('show_me', 'forms.genderPref.label', 'genderPref', ['everyone', 'man', 'woman', 'non_binary'])}
      {mine.length ? <ChipSelect testID="preferred" label={t('forms.preferredInterests.label')} options={mine} value={values.preferred_interest_ids} onChange={(preferred_interest_ids) => set({ preferred_interest_ids })} /> : null}
      <Switch testID="switch-discoverable" label={t('forms.discoverable.label')} value={values.discoverable} onChange={(discoverable) => set({ discoverable })} />
      {CHOICES.map((c) => select(c.key, c.label, c.group, c.values))}
      <Switch testID="switch-online" label={t('forms.online.label')} value={values.show_online} onChange={(show_online) => set({ show_online })} />
      <Switch testID="switch-last-seen" label={t('forms.lastSeen.label')} value={values.show_last_seen} onChange={(show_last_seen) => set({ show_last_seen })} />
      <Switch testID="switch-read-receipts" label={t('forms.readReceipts.label')} value={values.show_read_receipts ?? true} onChange={(show_read_receipts) => set({ show_read_receipts })} />
      <Switch testID="switch-typing" label={t('forms.typingIndicator.label')} value={values.show_typing ?? true} onChange={(show_typing) => set({ show_typing })} />
    </>
  );
}

export default function Preferences() {
  const { busy, errorSignal, api, submit } = useStepSubmit();
  return (
    <OnboardingLayout
      step="preferences"
      title={t('onboarding.preferences.title')}
      subtitle={t('onboarding.preferences.sub')}
      errorSignal={errorSignal}
      footer={() => <Button title={t('common.next')} trailingIcon="chevronRight" loading={busy} onPress={submit} testID="btn-submit" />}
    >
      {(data) => <Step data={data} api={api} />}
    </OnboardingLayout>
  );
}
