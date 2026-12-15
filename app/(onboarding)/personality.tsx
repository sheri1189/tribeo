import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { Slider } from '@/components/ui/Slider';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useOnboarding } from '@/features/onboarding/useOnboarding';
import { PERSONALITY_ITEMS, VALUE_KEYS, type PersonalityAnswers, type ValueKey } from '@/features/onboarding/questions';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

export default function Personality() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const save = useOnboarding((s) => s.save);
  const [answers, setAnswers] = useState<PersonalityAnswers>(() => ({ ...Object.fromEntries(PERSONALITY_ITEMS.map((i) => [i.id, 3])), ...(data.personality ?? {}) }));
  const [values, setValues] = useState<Partial<Record<ValueKey, number>>>(() => ({ ...Object.fromEntries(VALUE_KEYS.map((k) => [k, 3])), ...(data.values ?? {}) }));

  const next = () => {
    void save({ personality: answers, values }, 4);
    router.push('/(onboarding)/goals');
  };
  const fmt = (v: number[]) => ['', t('onb.disagree'), '', '', '', t('onb.agree')][v[0]] || String(v[0]);

  return (
    <OnboardingLayout step={3} title={t('onb.personalityTitle')} subtitle={t('onb.personalitySub')} onNext={next} testID="screen-onb-personality">
      {PERSONALITY_ITEMS.map((it) => (
        <Card key={it.id}>
          <Text variant="body" style={{ marginBottom: spacing.sm }}>{t(it.textKey)}</Text>
          <Slider min={1} max={5} step={1} value={[answers[it.id]]} onChange={(v) => setAnswers((a) => ({ ...a, [it.id]: v[0] }))} format={fmt} label={t(it.textKey)} testID={`slider-${it.id}`} />
        </Card>
      ))}
      <View style={{ marginTop: spacing.lg }}>
        <SectionHeader title={t('onb.valuesTitle')} subtitle={t('onb.valuesSub')} />
      </View>
      {VALUE_KEYS.map((k) => (
        <Card key={k}>
          <Text variant="body" style={{ marginBottom: spacing.sm }}>{t(`onbq.${k}`)}</Text>
          <Slider min={1} max={5} step={1} value={[values[k] ?? 3]} onChange={(v) => setValues((s) => ({ ...s, [k]: v[0] }))} format={fmt} label={t(`onbq.${k}`)} testID={`slider-${k}`} />
        </Card>
      ))}
    </OnboardingLayout>
  );
}
