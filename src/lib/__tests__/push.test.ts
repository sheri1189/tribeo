import { routeForNotification } from '../push';

jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn() }));
jest.mock('expo-device', () => ({ isDevice: false }));

describe('routeForNotification', () => {
  it('sends each notification type to the right screen', () => {
    expect(routeForNotification({ type: 'prompt' })).toBe('/(main)/today');
    expect(routeForNotification({ type: 'answered' })).toBe('/(main)/today');
    expect(routeForNotification({ type: 'appreciation' })).toBe('/(main)/thread');
    expect(routeForNotification({ type: 'circle_invite' })).toBe('/(main)');
    expect(routeForNotification({ type: 'meetup' })).toBe('/(main)/season');
    expect(routeForNotification(undefined)).toBe('/notifications');
  });
});
