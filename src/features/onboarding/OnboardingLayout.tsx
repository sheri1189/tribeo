import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/useAuth';
import { ONBOARDING_STEPS } from '@/features/auth/routing';
import { useOnboarding } from './useOnboarding';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type Props = {
  step: number; // 0-based
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onNext: () => void;
  nextLabel?: string;
  loading?: boolean;
  testID?: string;
};

/** Progress bar + "Step n of N", hydrates the saved draft once, and a sticky Continue footer. Back goes to the previous step. */
export function OnboardingLayout({ step, title, subtitle, children, onNext, nextLabel, loading, testID }: Props) {
  const router = useRouter();
  const profile = useAuth((s) => s.profile);
  const hydrate = useOnboarding((s) => s.hydrate);
  useEffect(() => {
    hydrate(profile?.onboarding_draft, profile?.first_name);
  }, [hydrate, profile?.onboarding_draft, profile?.first_name]);
  const total = ONBOARDING_STEPS.length;
  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      testID={testID}
      back={step > 0}
      onBack={() => router.replace(`/(onboarding)/${ONBOARDING_STEPS[Math.max(0, step - 1)]}` as never)}
      right={
        <Text variant="caption" color="textMuted">
          {t('onb.step', { n: step + 1, total })}
        </Text>
      }
      footer={<Button leadingIcon="chevronRight" title={nextLabel ?? t('common.continue')} onPress={onNext} loading={loading} testID="btn-next" />}
    >
      <View style={{ marginTop: -spacing.md, marginBottom: spacing.sm }}>
        <ProgressBar progress={(step + 1) / total} label={t('onb.step', { n: step + 1, total })} />
      </View>
      {children}
    </AuthLayout>
  );
}
