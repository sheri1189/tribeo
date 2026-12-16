/** Pure routing decision for a signed-in/out user. Kept free of React so it can be unit-tested. */
export type VerificationState = 'none' | 'pending' | 'approved' | 'rejected';

export type RoutingInput = {
  signedIn: boolean;
  profile: {
    date_of_birth: string | null;
    consented_at: string | null;
    onboarding_done: boolean | null;
    onboarding_step: number | null;
    status: string | null;
  } | null;
  verification: VerificationState | null;
};

export const ONBOARDING_STEPS = ['basics', 'circle-type', 'interests', 'personality', 'goals', 'availability', 'review'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function onboardingRoute(step: number | null | undefined): string {
  const i = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, step ?? 0));
  return `/(onboarding)/${ONBOARDING_STEPS[i]}`;
}

export function nextRoute(s: RoutingInput): string {
  if (!s.signedIn) return '/(auth)/welcome';
  const p = s.profile;
  if (!p || s.verification === null) return '/loading';
  if (p.status === 'banned' || p.status === 'suspended') return '/restricted';
  if (!p.date_of_birth) return '/(auth)/age-gate';
  if (!p.consented_at) return '/(auth)/terms';
  if (s.verification !== 'approved') return '/(auth)/verify-selfie';
  if (!p.onboarding_done) return onboardingRoute(p.onboarding_step);
  return '/(main)';
}

const SIGNED_OUT_SCREENS = ['welcome', 'sign-in', 'sign-up', 'forgot-password', 'reset-password', 'phone', 'otp'];

/**
 * Decides whether the user must be redirected from where they currently are (expo-router segments).
 * Returns the target route or null to stay. Signed-in users may roam freely inside the `(main)` area and
 * non-gated routes (circle/…, safety/…, dev/…) once fully onboarded; before that they are held at their step.
 */
export function guardRedirect(target: string, segments: readonly string[], recovering: boolean, signedIn: boolean): string | null {
  const [group, screen] = segments;
  if (target === '/loading') return null;
  if (recovering && group === '(auth)' && screen === 'reset-password') return null;
  if (!signedIn) {
    if (group === 'dev') return null;
    return group === '(auth)' && SIGNED_OUT_SCREENS.includes(screen ?? '') ? null : target;
  }
  if (target === '/restricted') return group === 'restricted' ? null : target;
  if (target === '/(main)') return group === 'restricted' || group === '(auth)' || group === '(onboarding)' || group === undefined || segments.length === 0 ? target : null;
  if (target.startsWith('/(onboarding)')) return group === '(onboarding)' ? null : target;
  // /(auth)/<screen>
  return `/${group}/${screen}` === target ? null : target;
}
