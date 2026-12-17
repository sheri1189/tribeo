import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ONBOARDING_STEPS, type OnboardingStep } from '@/features/auth/routing';
import { signOut } from '@/features/auth/api';
import { StateView } from '@/components/StateView';
import { IconButton } from '@/components/ui/IconButton';
import { ProgressStepper } from '@/components/ui/ProgressStepper';
import { SkeletonList } from '@/components/ui/Skeleton';
import { t } from '@/i18n';
import { useOnboarding, type MyOnboarding } from './api';

const href = (step: OnboardingStep) => `/(onboarding)/${step}` as never;

/** Where "back" and "continue" lead. A step opened from the review screen returns there. */
export function useStepNav(step: OnboardingStep) {
  const router = useRouter();
  const from = useLocalSearchParams<{ from?: string }>().from;
  const fromReview = from === 'review';
  const editing = from === 'edit';
  const i = ONBOARDING_STEPS.indexOf(step);
  const go = (to: number) => router.replace(href(ONBOARDING_STEPS[to] as OnboardingStep));
  return {
    next: () => (editing ? router.back() : go(fromReview ? ONBOARDING_STEPS.length - 1 : i + 1)),
    back: editing ? () => router.back() : i === 0 ? undefined : () => go(fromReview ? ONBOARDING_STEPS.length - 1 : i - 1),
    editing,
    jump: go,
    index: i,
  };
}

export type OnboardingLayoutProps = {
  step: OnboardingStep;
  title: string;
  subtitle: string;
  footer?: (data: MyOnboarding) => React.ReactNode;
  errorSignal?: number;
  children: (data: MyOnboarding) => React.ReactNode;
};

/** Stepper, title, loading/error/offline states and log out, shared by every onboarding step. */
export function OnboardingLayout({ step, title, subtitle, footer, errorSignal, children }: OnboardingLayoutProps) {
  const query = useOnboarding();
  const nav = useStepNav(step);
  const data = query.data;
  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      back={!!nav.back}
      onBack={nav.back}
      errorSignal={errorSignal}
      testID={`screen-onboarding-${step}`}
      right={nav.editing ? undefined : <IconButton icon="leave" label={t('buttons.logOut')} onPress={() => void signOut()} testID="btn-logout" />}
      footer={data ? footer?.(data) : undefined}
    >
      {nav.editing ? null : (
      <ProgressStepper
          steps={ONBOARDING_STEPS.map((s) => t(`onboarding.steps.${s}`))}
          current={nav.index}
          reached={data?.profile.onboarding_step ?? nav.index}
          onSelect={nav.jump}
        />
      )}
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()} skeleton={<SkeletonList />}>
        {data ? children(data) : null}
      </StateView>
    </AuthLayout>
  );
}
