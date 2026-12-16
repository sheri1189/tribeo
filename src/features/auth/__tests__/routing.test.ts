import { nextRoute, guardRedirect, onboardingRoute, type RoutingInput } from '../routing';
import { parseAuthUrl } from '../authUrl';

const base = { date_of_birth: '1995-01-01', consented_at: '2026-01-01', onboarding_done: false, onboarding_step: 0, status: 'active' };
const input = (o: Partial<RoutingInput['profile']> | null, verification: RoutingInput['verification'] = 'approved', signedIn = true): RoutingInput => ({
  signedIn,
  profile: o === null ? null : { ...base, ...o },
  verification,
});

describe('nextRoute', () => {
  it('sends signed-out users to welcome', () => expect(nextRoute(input({}, null, false))).toBe('/(auth)/welcome'));
  it('waits while the profile loads', () => expect(nextRoute(input(null, null))).toBe('/loading'));
  it('requires DOB first, then consent, then verification', () => {
    expect(nextRoute(input({ date_of_birth: null }))).toBe('/(auth)/age-gate');
    expect(nextRoute(input({ consented_at: null }))).toBe('/(auth)/terms');
    expect(nextRoute(input({}, 'none'))).toBe('/(auth)/verify-selfie');
    expect(nextRoute(input({}, 'pending'))).toBe('/(auth)/verify-selfie');
    expect(nextRoute(input({}, 'rejected'))).toBe('/(auth)/verify-selfie');
  });
  it('resumes onboarding at the saved step and then enters the app', () => {
    expect(nextRoute(input({ onboarding_step: 2 }))).toBe('/(onboarding)/interests');
    expect(nextRoute(input({ onboarding_step: 99 }))).toBe('/(onboarding)/review');
    expect(nextRoute(input({ onboarding_done: true }))).toBe('/(main)');
  });
  it('clamps weird steps', () => expect(onboardingRoute(-4)).toBe('/(onboarding)/basics'));
});

describe('guardRedirect', () => {
  it('lets signed-out users browse auth screens only', () => {
    expect(guardRedirect('/(auth)/welcome', ['(auth)', 'sign-in'], false, false)).toBeNull();
    expect(guardRedirect('/(auth)/welcome', ['(main)'], false, false)).toBe('/(auth)/welcome');
  });
  it('keeps the recovery screen', () => expect(guardRedirect('/(main)', ['(auth)', 'reset-password'], true, true)).toBeNull());
  it('moves finished users out of auth/onboarding but leaves other routes alone', () => {
    expect(guardRedirect('/(main)', ['(auth)', 'welcome'], false, true)).toBe('/(main)');
    expect(guardRedirect('/(main)', ['(onboarding)', 'review'], false, true)).toBe('/(main)');
    expect(guardRedirect('/(main)', ['circle', '[id]'], false, true)).toBeNull();
  });
  it('holds unfinished users at their gate', () => {
    expect(guardRedirect('/(auth)/terms', ['(auth)', 'age-gate'], false, true)).toBe('/(auth)/terms');
    expect(guardRedirect('/(auth)/terms', ['(auth)', 'terms'], false, true)).toBeNull();
    expect(guardRedirect('/(onboarding)/basics', ['(main)'], false, true)).toBe('/(onboarding)/basics');
    expect(guardRedirect('/(onboarding)/basics', ['(onboarding)', 'goals'], false, true)).toBeNull();
  });
});

describe('parseAuthUrl', () => {
  it('reads implicit tokens from the fragment', () => {
    const p = parseAuthUrl('circlesync://reset-password#access_token=a&refresh_token=r&type=recovery');
    expect(p).toMatchObject({ accessToken: 'a', refreshToken: 'r', type: 'recovery' });
  });
  it('reads PKCE codes and errors', () => {
    expect(parseAuthUrl('circlesync://reset-password?code=abc').code).toBe('abc');
    expect(parseAuthUrl('circlesync://reset-password#error=access_denied&error_description=expired').error).toBe('expired');
  });
  it('handles empty input', () => expect(parseAuthUrl(null)).toEqual({}));
});

describe('restricted accounts', () => {
  const profile = { date_of_birth: '2000-01-01', consented_at: '2026-01-01', onboarding_done: true, onboarding_step: 6, status: 'banned' };

  it('holds banned and suspended users on the restricted screen', () => {
    for (const status of ['banned', 'suspended']) {
      const target = nextRoute({ signedIn: true, profile: { ...profile, status }, verification: 'approved' });
      expect(target).toBe('/restricted');
      expect(guardRedirect(target, ['(main)', 'today'], false, true)).toBe('/restricted');
      expect(guardRedirect(target, ['restricted'], false, true)).toBeNull();
    }
  });

  it('releases the screen once the account is active again', () => {
    expect(guardRedirect('/(main)', ['restricted'], false, true)).toBe('/(main)');
  });
});
