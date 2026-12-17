import { guardRedirect, nextRoute, onboardingRoute, type AccountState } from '../routing';

const account = (over: Partial<AccountState> = {}): AccountState => ({
  status: 'active', consented: true, onboarding_done: true, onboarding_step: 6, first_name: 'Sam', username: 'sam', ...over,
});

describe('nextRoute', () => {
  it('sends signed-out users to welcome', () => expect(nextRoute({ signedIn: false, account: null })).toBe('/(auth)/welcome'));
  it('waits while the account is loading', () => expect(nextRoute({ signedIn: true, account: null })).toBe('/loading'));
  it.each(['suspended', 'banned', 'deactivated', 'pending_deletion'] as const)('holds %s accounts', (status) =>
    expect(nextRoute({ signedIn: true, account: account({ status }) })).toBe('/restricted'));
  it('asks for consent before anything else', () => expect(nextRoute({ signedIn: true, account: account({ consented: false, onboarding_done: false }) })).toBe('/(auth)/consent'));
  it('resumes onboarding at the saved step', () => expect(nextRoute({ signedIn: true, account: account({ onboarding_done: false, onboarding_step: 2 }) })).toBe('/(onboarding)/location'));
  it('opens the app once onboarded', () => expect(nextRoute({ signedIn: true, account: account() })).toBe('/(main)'));
  it('clamps an out-of-range step', () => {
    expect(onboardingRoute(-1)).toBe('/(onboarding)/basics');
    expect(onboardingRoute(99)).toBe('/(onboarding)/review');
  });
});

describe('guardRedirect', () => {
  it('lets signed-out users use the auth screens and legal pages', () => {
    expect(guardRedirect('/(auth)/welcome', ['(auth)', 'sign-up'], false, false)).toBeNull();
    expect(guardRedirect('/(auth)/welcome', ['(auth)', 'verify-email'], false, false)).toBeNull();
    expect(guardRedirect('/(auth)/welcome', ['legal', '[doc]'], false, false)).toBeNull();
    expect(guardRedirect('/(auth)/welcome', ['(main)'], false, false)).toBe('/(auth)/welcome');
  });
  it('lets a user go back to an earlier onboarding step', () => expect(guardRedirect('/(onboarding)/interests', ['(onboarding)', 'basics'], false, true)).toBeNull());
  it('keeps unfinished users inside onboarding', () => expect(guardRedirect('/(onboarding)/photos', ['(main)'], false, true)).toBe('/(onboarding)/photos'));
  it('lets finished users open onboarding screens to edit their profile', () => expect(guardRedirect('/(main)', ['(onboarding)', 'basics'], false, true)).toBeNull());
  it('keeps an invitation link open whether or not you are signed in', () => {
    expect(guardRedirect('/(auth)/welcome', ['invite', 'abc'], false, false)).toBeNull();
    expect(guardRedirect('/(main)', ['invite', 'abc'], false, true)).toBeNull();
  });
  it('moves finished users out of the auth screens', () => expect(guardRedirect('/(main)', ['(auth)', 'sign-in'], false, true)).toBe('/(main)'));
});
