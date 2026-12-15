import React, { useMemo } from 'react';
import { Controller } from 'react-hook-form';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Text } from '@/components/ui/Text';
import { FormField } from '@/components/ui/FormField';
import { StateView } from '@/components/StateView';
import { useAppForm } from '@/lib/form/useAppForm';
import { interestsSchema, type InterestsValues } from '@/features/onboarding/schemas';
import { useOnboarding } from '@/features/onboarding/useOnboarding';
import { useInterestsCatalog } from '@/features/onboarding/queries';
import { t } from '@/i18n';

export default function Interests() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const save = useOnboarding((s) => s.save);
  const catalog = useInterestsCatalog();
  const form = useAppForm<InterestsValues>(interestsSchema, { values: { interests: data.interests ?? [], interestText: data.interestText ?? '' } });
  const options = useMemo(() => (catalog.data ?? []).map((i) => ({ value: i.slug, label: i.label })), [catalog.data]);
  const count = form.watch('interests').length;

  const next = form.handleSubmit((v) => {
    void save({ interests: v.interests, interestText: v.interestText }, 3);
    router.push('/(onboarding)/personality');
  });

  return (
    <OnboardingLayout step={2} title={t('onb.interestsTitle')} subtitle={t('onb.interestsSub')} onNext={next} testID="screen-onb-interests">
      <StateView loading={catalog.isLoading} error={catalog.error} onRetry={() => void catalog.refetch()}>
        <Text variant="caption" color={count >= 5 && count <= 12 ? 'success' : 'textMuted'}>{t('onb.interestsCount', { n: count })}</Text>
        <Controller control={form.control} name="interests" render={({ field, fieldState }) => (
          <ChipGroup options={options} value={field.value} onChangeValue={field.onChange} max={12} searchable searchPlaceholder={t('forms.interestSearch.placeholder')} error={fieldState.error?.message} testID="chips-interests" />
        )} />
        <FormField control={form.control} name="interestText" label={t('forms.interestFree.label')} placeholder={t('forms.interestFree.placeholder')} helper={t('forms.interestFree.helper')} icon="sparkles" maxLength={120} />
      </StateView>
    </OnboardingLayout>
  );
}
