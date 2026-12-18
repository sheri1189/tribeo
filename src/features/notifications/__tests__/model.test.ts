import { notificationCopy, notificationDayGroup, notificationIcon, notificationRoute } from '../model';

describe('notification routes', () => {
  it('routes calls, messages, events, tribes and Table Talk', () => {
    expect(
      notificationRoute('call_incoming', { call_id: 'call-1', conversation_id: 'chat-1', kind: 'video' }),
    ).toEqual({
      pathname: '/(main)/call',
      params: { call: 'call-1', conversation: 'chat-1', kind: 'video', incoming: '1' },
    });
    expect(notificationRoute('call_missed', {})).toEqual({ pathname: '/(main)/calls' });
    expect(notificationRoute('message', { conversation_id: 'chat-1' })?.pathname).toBe('/(main)/chat/[id]');
    expect(notificationRoute('event_invite', { event_id: 'event-1' })?.pathname).toBe('/(main)/events/[id]');
    expect(notificationRoute('tribe_invite', { tribe_id: 'tribe-1' })?.pathname).toBe('/(main)/tribes/[id]');
    expect(notificationRoute('table_talk_new', { table_talk_id: 'talk-1' })?.pathname).toBe(
      '/(main)/table-talk/[id]',
    );
  });

  it('routes followers, friend requests, system announcements and Tribe activity refs', () => {
    expect(notificationRoute('new_follower', { actor_id: 'user-1' })).toEqual({
      pathname: '/(main)/profile/[id]',
      params: { id: 'user-1' },
    });
    expect(notificationRoute('friend_request', { actor_id: 'user-1' })?.pathname).toBe('/(main)/(tabs)/friends');
    expect(notificationRoute('system_announcement', {})?.pathname).toBe('/(main)/notifications');
    expect(notificationRoute('tribe_activity', { ref_id: 'event-1', kind: 'event' })?.pathname).toBe(
      '/(main)/events/[id]',
    );
    expect(notificationRoute('tribe_activity', { ref_id: 'talk-1', kind: 'table_talk' })?.pathname).toBe(
      '/(main)/table-talk/[id]',
    );
  });
});

describe('notification copy and grouping', () => {
  it('uses actor and target names and falls back for unknown types', () => {
    const copy = notificationCopy({
      type: 'friend_request',
      data: {},
      actor: { user_id: 'user-1', first_name: 'Emily', username: 'emily', photo: null, verified: false },
      target_title: null,
    });
    expect(copy.title).toContain('Emily');
    expect(copy.body).not.toContain('notifications.types');

    expect(
      notificationCopy({ type: 'unknown_type', data: {}, actor: null, target_title: 'Austin Hikers' }).body,
    ).toBe('Austin Hikers');
  });

  it('groups by calendar day and picks category icons', () => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const earlier = new Date(now);
    earlier.setDate(now.getDate() - 4);
    expect(notificationDayGroup(now.toISOString())).toBe('today');
    expect(notificationDayGroup(yesterday.toISOString())).toBe('yesterday');
    expect(notificationDayGroup(earlier.toISOString())).toBe('earlier');
    expect(notificationIcon('call_missed', 'messages')).toBe('phone');
    expect(notificationIcon('event_invite', 'events')).toBe('calendar');
    expect(notificationIcon('system_announcement', 'system')).toBe('bell');
  });
});
