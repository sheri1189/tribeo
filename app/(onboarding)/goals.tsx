import React from 'react';
import { Controller } from 'react-hook-form';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useAppForm } from '@/lib/form/useAppForm';
import { goalsSchema, type GoalsValues } from '@/features/onboarding/schemas';
import { useOnboarding } from '@/features/onboarding/useOnboarding';
import { GOALS } from '@/features/onboarding/questions';
import { t } from '@/i18n';

const LABEL: Record<(typeof GOALS)[number], string> = { friends: 'onb.goalFriends', accountability: 'onb.goalAccountability', hobby: 'onb.goalHobby', city: 'onb.goalCity', network: 'onb.goalNetwork' };

export default function Goals() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const save = useOnboarding((s) => s.save);
  const form = useAppForm<GoalsValues>(goalsSchema, { values: { goals: data.goals ?? [] } });
  const next = form.handleSubmit((v) => {
    void save({ goals: v.goals }, 5);
    router.push('/(onboarding)/availability');
  });
  return (
    <OnboardingLayout step={4} title={t('onb.goalsTitle')} subtitle={t('onb.goalsSub')} onNext={next} testID="screen-onb-goals">
      <Controller control={form.control} name="goals" render={({ field, fieldState }) => (
        <ChipGroup options={GOALS.map((g) => ({ value: g, label: t(LABEL[g]) }))} value={field.value} onChangeValue={field.onChange} max={GOALS.length} error={fieldState.error?.message} testID="chips-goals" />
      )} />
    </OnboardingLayout>
  );
}
