import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import Discover from '../../../../app/(main)/(tabs)/index';
import { toFilters } from '../model';
import { useFilters } from '../useDeck';
import { mockRpc, show } from '../../../../test/app';
import '@/i18n';

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({}),
}));

const person = (id: string, first_name: string) => ({
  user_id: id, first_name, username: id, photo: null, verified: false, age: 29, city: 'Austin', distance_km: 3, bio: null,
  photos: [], interests: ['Hiking'], shared_interests: [], shared_activities: [], mutual_friends: 0,
  relation: { friend: false, request: null, request_id: null, following: null },
});

beforeEach(() => useFilters.setState({ filters: {}, section: 'recommended' }));

it('records a save and moves to the next person', async () => {
  const rpc = mockRpc({ discover: [person('a', 'Emily'), person('b', 'Jake')] });
  await show(<Discover />);
  expect(await screen.findByText('Emily, 29')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('btn-save'));
  await waitFor(() => expect(rpc.calls).toContainEqual({ fn: 'record_interaction', args: { p_target: 'a', p_action: 'saved' } }));
  expect(screen.queryByText('Emily, 29')).toBeNull();
  expect(screen.getByText('Jake, 29')).toBeTruthy();
});

it('says so when there is nobody to show', async () => {
  mockRpc({ discover: [] });
  await show(<Discover />);
  expect(await screen.findByTestId('state-empty')).toBeTruthy();
});

it('turns the filter form into server filters', () => {
  expect(toFilters({ age_min: '25', age_max: '', distance: '10', gender: '', interest_ids: [], verified_only: false, active: '24' }, 'mi'))
    .toEqual({ age_min: 25, max_distance_km: 16, active_within_hours: 24 });
});
