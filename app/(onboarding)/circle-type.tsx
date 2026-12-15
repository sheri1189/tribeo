import React from 'react';
import { Controller } from 'react-hook-form';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Banner } from '@/components/ui/Banner';
import { useAppForm } from '@/lib/form/useAppForm';
import { circleTypeSchema, type CircleTypeValues } from '@/features/onboarding/schemas';
import { useOnboarding } from '@/features/onboarding/useOnboarding';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

export default function CircleType() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const save = useOnboarding((s) => s.save);
  const form = useAppForm<CircleTypeValues>(circleTypeSchema, { values: { circlePref: data.circlePref ?? 'mixed', agePrefRange: data.agePrefRange ?? 8 } });
  const pref = form.watch('circlePref');
  const mismatch = (pref === 'women_only' && data.gender !== 'woman') || (pref === 'men_only' && data.gender !== 'man');

  const next = form.handleSubmit((v) => {
    if (mismatch) return;
    void save(v, 2);
    router.push('/(onboarding)/interests');
  });

  const options = [
    { v: 'mixed', title: t('onb.mixed'), hint: t('onb.mixedHint'), icon: 'circle' as const },
    { v: 'women_only', title: t('onb.womenOnly'), hint: t('onb.womenOnlyHint'), icon: 'heart' as const },
    { v: 'men_only', title: t('onb.menOnly'), hint: t('onb.menOnlyHint'), icon: 'heart' as const },
  ];
  return (
    <OnboardingLayout step={1} title={t('onb.typeTitle')} subtitle={t('onb.typeSub')} onNext={next} testID="screen-onb-type">
      <Controller control={form.control} name="circlePref" render={({ field }) => (
        <View style={{ gap: spacing.md }}>
          {options.map((o) => (
            <Card key={o.v} onPress={() => field.onChange(o.v as never)} glow={field.value === o.v} accessibilityLabel={o.title} testID={`type-${o.v}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Icon name={field.value === o.v ? 'success' : o.icon} size={24} color={field.value === o.v ? 'primary' : 'textMuted'} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{o.title}</Text>
                  <Text variant="caption" color="textMuted">{o.hint}</Text>
                </View>
              </View>
            </Card>
          ))}
        </View>
      )} />
      {mismatch ? <Banner tone="warning" message={t('onb.typeMismatch')} /> : null}
      <Text variant="label" color="textSecondary">{t('onb.ageBand')}</Text>
      <Controller control={form.control} name="agePrefRange" render={({ field }) => (
        <>
          <SegmentedControl segments={[{ value: '5', label: '±5' }, { value: '8', label: '±8' }, { value: '60', label: t('common.any') }]} value={String(field.value)} onChange={(v) => field.onChange(Number(v) as never)} testID="seg-age" />
          <Text variant="caption" color="textMuted">{field.value === 5 ? t('onb.ageClose') : field.value === 8 ? t('onb.ageMid') : t('onb.ageAny')}</Text>
        </>
      )} />
    </OnboardingLayout>
  );
}
