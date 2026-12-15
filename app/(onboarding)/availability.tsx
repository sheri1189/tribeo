import React from 'react';
import { Controller } from 'react-hook-form';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Text } from '@/components/ui/Text';
import { useAppForm } from '@/lib/form/useAppForm';
import { availabilitySchema, type AvailabilityValues } from '@/features/onboarding/schemas';
import { useOnboarding } from '@/features/onboarding/useOnboarding';
import { DAYPARTS, NOTIFY_TIMES } from '@/features/onboarding/questions';
import { t } from '@/i18n';

export default function Availability() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const save = useOnboarding((s) => s.save);
  const form = useAppForm<AvailabilityValues>(availabilitySchema, { values: { slots: data.slots ?? [], budget: data.budget ?? 'mid', notifyTime: data.notifyTime ?? '19:00' } });
  const next = form.handleSubmit((v) => {
    void save({ slots: v.slots, budget: v.budget, notifyTime: v.notifyTime }, 6);
    router.push('/(onboarding)/review');
  });
  const slotOptions = (day: 'weekday' | 'weekend') => DAYPARTS.map((p) => ({ value: `${day}:${p}`, label: t(`onb.${p}`) }));
  return (
    <OnboardingLayout step={5} title={t('onb.availabilityTitle')} subtitle={t('onb.availabilitySub')} onNext={next} testID="screen-onb-availability">
      <Controller control={form.control} name="slots" render={({ field, fieldState }) => (
        <>
          <Text variant="label" color="textSecondary">{t('onb.weekdays')}</Text>
          <ChipGroup options={slotOptions('weekday')} value={field.value.filter((s) => s.startsWith('weekday'))} onChangeValue={(v) => field.onChange([...field.value.filter((s) => !s.startsWith('weekday')), ...v])} max={3} testID="chips-weekday" />
          <Text variant="label" color="textSecondary">{t('onb.weekends')}</Text>
          <ChipGroup options={slotOptions('weekend')} value={field.value.filter((s) => s.startsWith('weekend'))} onChangeValue={(v) => field.onChange([...field.value.filter((s) => !s.startsWith('weekend')), ...v])} max={3} error={fieldState.error?.message} testID="chips-weekend" />
        </>
      )} />
      <SectionHeader title={t('onb.budget')} />
      <Controller control={form.control} name="budget" render={({ field }) => (
        <>
          <SegmentedControl segments={[{ value: 'low', label: '$' }, { value: 'mid', label: '$$' }, { value: 'high', label: '$$$' }]} value={field.value} onChange={field.onChange} testID="seg-budget" />
          <Text variant="caption" color="textMuted">{field.value === 'low' ? t('onb.budgetLow') : field.value === 'mid' ? t('onb.budgetMid') : t('onb.budgetHigh')}</Text>
        </>
      )} />
      <SectionHeader title={t('onb.notifyTitle')} subtitle={t('onb.notifySub')} />
      <Controller control={form.control} name="notifyTime" render={({ field }) => (
        <ChipGroup options={NOTIFY_TIMES.map((x) => ({ value: x, label: x }))} value={[field.value]} onChangeValue={(v) => field.onChange(v[v.length - 1] ?? field.value)} max={5} testID="chips-notify" />
      )} />
    </OnboardingLayout>
  );
}
