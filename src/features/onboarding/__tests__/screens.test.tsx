import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import Account from '../../../../app/(main)/account';
import Basics from '../../../../app/(onboarding)/basics';
import Interests from '../../../../app/(onboarding)/interests';
import Review from '../../../../app/(onboarding)/review';
import '@/i18n';

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({}),
}));

const blank = {
  profile: { username: null, first_name: null, last_name: null, gender: null, pronouns: null, bio: null, occupation: null, education: null, relationship_status: null, show_relationship: false, hometown: null, onboarding_step: 0, onboarding_completed_at: null },
  date_of_birth: null, age: null, location: null, photos: [], interest_ids: [], custom_interests: [], lifestyle: null, languages: [],
  preferences: { age_min: 21, age_max: 40, max_distance_km: 25, show_me: 'everyone', preferred_interest_ids: [], who_can_request: 'everyone', discoverable: true, distance_visibility: 'everyone', profile_visibility: 'everyone', who_can_message: 'friends', who_can_follow: 'everyone', who_can_add_groups: 'friends', show_online: true, show_last_seen: true, show_read_receipts: true, show_typing: true },
  verification: 'none',
};

const calls: string[] = [];
let answers: Record<string, { data: unknown; error: unknown }> = {};

beforeEach(() => {
  calls.length = 0;
  answers = { get_my_onboarding: { data: blank, error: null } };
  jest.spyOn(supabase, 'rpc').mockImplementation(((fn: string) => {
    calls.push(fn);
    return Promise.resolve(answers[fn] ?? { data: null, error: null });
  }) as never);
});

const show = (node: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>{node}</QueryClientProvider>
    </SafeAreaProvider>,
  );

it('shows field errors and saves nothing when basics are empty', async () => {
  await show(<Basics />);
  await screen.findByTestId('field-first_name');
  await fireEvent.press(screen.getByTestId('btn-submit'));
  await waitFor(() => expect(screen.getAllByText('This field is required.').length).toBeGreaterThanOrEqual(4));
  expect(calls).not.toContain('save_basics');
});

it('puts a server rejection on the field it belongs to', async () => {
  answers.get_my_onboarding = { data: { ...blank, date_of_birth: '1998-04-02', profile: { ...blank.profile, first_name: 'Emily', last_name: 'Carter', username: 'emily.c', gender: 'woman' } }, error: null };
  answers.save_basics = { data: null, error: { message: 'taken', details: 'username' } };
  await show(<Basics />);
  await screen.findByTestId('field-first_name');
  await fireEvent.press(screen.getByTestId('btn-submit'));
  expect(await screen.findByText('That username is taken.')).toBeTruthy();
  expect(screen.getByDisplayValue('Emily')).toBeTruthy();
});

it('needs three interests before saving', async () => {
  await show(<Interests />);
  await screen.findByTestId('interest-count');
  await fireEvent.press(screen.getByTestId('btn-submit'));
  expect(await screen.findByText('Pick at least 3 interests.')).toBeTruthy();
  expect(calls).not.toContain('save_interests');
});

it('keeps Finish disabled and says what is missing', async () => {
  await show(<Review />);
  expect(await screen.findByTestId('review-missing')).toBeTruthy();
  expect(screen.getByTestId('btn-finish').props.accessibilityState.disabled).toBe(true);
});

it('asks for the password before deleting an account', async () => {
  await show(<Account />);
  await fireEvent.press(screen.getByTestId('btn-delete'));
  expect(await screen.findByText('This field is required.')).toBeTruthy();
  expect(calls).not.toContain('request_account_deletion');
});
