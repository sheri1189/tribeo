import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import Friends from '../../../../app/(main)/(tabs)/friends';
import Report from '../../../../app/(main)/report';
import { channelUrl } from '../invite';
import { RelationActions } from '../RelationActions';
import { mockRpc, show } from '../../../../test/app';
import '@/i18n';

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({ type: 'user', user: 'u1' }),
}));

it('accepts a friend request from the list', async () => {
  const rpc = mockRpc({
    my_friends: [],
    my_friend_requests: { incoming: [{ id: 'r1', user_id: 'u1', first_name: 'Jake', username: 'jake_t', photo: null, verified: false, message: 'Hi!' }], outgoing: [] },
  });
  await show(<Friends />);
  await fireEvent.press(await screen.findByTestId('segmented-incoming'));
  await fireEvent.press(await screen.findByTestId('accept-r1'));
  await waitFor(() => expect(rpc.calls).toContainEqual({ fn: 'respond_friend_request', args: { p_id: 'r1', p_accept: true } }));
});

it('sends a friend request with its message only after asking', async () => {
  const rpc = mockRpc({ send_friend_request: 'r2' });
  await show(<RelationActions person={{ user_id: 'u1', first_name: 'Emily', relation: { friend: false, request: null, request_id: null, following: null } }} />);
  await fireEvent.press(screen.getByTestId('btn-add-friend'));
  expect(rpc.names()).not.toContain('send_friend_request');
  await fireEvent.changeText(await screen.findByPlaceholderText('Say hi — e.g. We both love hiking!'), 'Hello');
  await fireEvent.press(screen.getByTestId('btn-submit'));
  await waitFor(() => expect(rpc.calls).toContainEqual({ fn: 'send_friend_request', args: { p_user: 'u1', p_message: 'Hello' } }));
});

it('does not send a report without a reason', async () => {
  const rpc = mockRpc();
  await show(<Report />);
  await fireEvent.press(screen.getByTestId('btn-submit'));
  expect(await screen.findByText('This field is required.')).toBeTruthy();
  expect(rpc.names()).not.toContain('submit_report');
});

it('builds the link for each channel', () => {
  expect(channelUrl('whatsapp', '(555) 123-4567', 'hi there', 's')).toBe('https://wa.me/5551234567?text=hi%20there');
  expect(channelUrl('sms', '+1 (555) 123-4567', 'a&b', 's')).toBe('sms:+15551234567?body=a%26b');
  expect(channelUrl('share', '', 'x', 's')).toBeNull();
});
