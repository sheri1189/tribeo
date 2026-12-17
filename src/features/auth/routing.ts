/** Pure routing decision for a signed-in/out user. Kept free of React so it can be unit-tested. */
export type AccountStatus = 'active' | 'deactivated' | 'suspended' | 'banned' | 'pending_deletion';

export type AccountState = {
  status: AccountStatus;
  consented: boolean;
  onboarding_done: boolean;
  onboarding_step: number;
  first_name: string | null;
  username: string | null;
};

export const ONBOARDING_STEPS = ['basics', 'photos', 'location', 'interests', 'lifestyle', 'preferences', 'review'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function onboardingRoute(step: number): string {
  const i = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, step));
  return `/(onboarding)/${ONBOARDING_STEPS[i]}`;
}

export function nextRoute(s: { signedIn: boolean; account: AccountState | null }): string {
  if (!s.signedIn) return '/(auth)/welcome';
  const a = s.account;
  if (!a) return '/loading';
  if (a.status !== 'active') return '/restricted';
  if (!a.consented) return '/(auth)/consent';
  if (!a.onboarding_done) return onboardingRoute(a.onboarding_step);
  return '/(main)';
}

const SIGNED_OUT_SCREENS = ['welcome', 'sign-in', 'sign-up', 'verify-email', 'forgot-password', 'reset-password'];

/**
 * Where to send the user given where they are (expo-router segments). Returns null to stay.
 * `/legal/*` is always reachable. During onboarding any step may be opened (to go back and edit);
 * the server keeps the furthest step reached.
 */
export function guardRedirect(target: string, segments: readonly string[], recovering: boolean, signedIn: boolean): string | null {
  const [group, screen] = segments;
  if (target === '/loading') return null;
  // Invitation links work signed in or out.
  if (group === 'legal' || group === 'invite') return null;
  if (recovering && group === '(auth)' && screen === 'reset-password') return null;
  if (!signedIn) {
    if (group === 'dev') return null;
    return group === '(auth)' && SIGNED_OUT_SCREENS.includes(screen ?? '') ? null : target;
  }
  if (target === '/restricted') return group === 'restricted' ? null : target;
  // Onboarding screens stay reachable afterwards: they double as the profile editor.
  if (target === '/(main)') return group === undefined || group === 'restricted' || group === '(auth)' ? target : null;
  if (target.startsWith('/(onboarding)')) return group === '(onboarding)' ? null : target;
  return `/${group}/${screen}` === target ? null : target;
}
