import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startLocalDb, type LocalDb } from './local';
import { failure, onboard, person, type Person } from './helpers';

let local: LocalDb;
before(async () => {
  local = await startLocalDb();
});
after(async () => {
  await local.stop();
});

async function member(): Promise<Person> {
  const p = await person(local);
  await onboard(local, p);
  return p;
}

async function befriend(a: Person, b: Person): Promise<void> {
  await b.rpc('respond_friend_request', await a.rpc('send_friend_request', b.id), true);
}

type Pref = { category: string; push: boolean; in_app: boolean; email: boolean };
type Settings = {
  preferences: Pref[];
  settings: {
    sound_enabled: boolean;
    sound: string;
    quiet_from: string | null;
    quiet_to: string | null;
    timezone: string;
  };
  muted_conversations: { id: string }[];
  muted_tribes: { id: string }[];
};

async function saveSettings(
  p: Person,
  patch: (pref: Pref) => Pref,
  settings: Partial<Settings['settings']> = {},
): Promise<void> {
  const current = await p.rpc<Settings>('get_notification_settings');
  await p.rpc('save_notification_settings', {
    preferences: current.preferences.map(patch),
    settings: { ...current.settings, ...settings },
  });
}

async function notify(
  userId: string,
  category: string,
  type: string,
  data: Record<string, unknown>,
  dedupe: string,
): Promise<void> {
  await local.admin.query('select private.notify($1, $2, $3, $4::jsonb, $5)', [
    userId,
    category,
    type,
    JSON.stringify(data),
    dedupe,
  ]);
}

describe('notification preferences, quiet hours, dedupe and delivery', () => {
  it('queues email during quiet hours, defers without burning attempts, and de-duplicates', async () => {
    const a = await member();
    const b = await member();
    await saveSettings(
      a,
      (pref) => (pref.category === 'messages' ? { ...pref, push: false, in_app: true, email: true } : pref),
      { quiet_from: '00:00', quiet_to: '23:59', timezone: 'UTC' },
    );

    await notify(a.id, 'messages', 'message', { actor_id: b.id, preview: 'Coffee at 5?' }, 'test:message:1');
    await notify(a.id, 'messages', 'message', { actor_id: b.id, preview: 'Coffee at 5?' }, 'test:message:1');

    const rows = await local.admin.query<{ id: string; channel: string; status: string; attempts: number }>(
      `select l.id, l.channel, l.status, l.attempts
       from notification_delivery_logs l
       join notifications n on n.id = l.notification_id
       where n.user_id = $1 and n.dedupe_key = 'test:message:1'`,
      [a.id],
    );
    assert.equal(rows.rowCount, 1);
    assert.equal(rows.rows[0]?.channel, 'email');
    assert.equal(rows.rows[0]?.status, 'queued');

    const pendingDuringQuiet = (
      await local.admin.query<{ out: { log_id: string }[] }>(
        'select public.pending_email_deliveries(100) as out',
      )
    ).rows[0]?.out ?? [];
    assert.equal(pendingDuringQuiet.some((item) => item.log_id === rows.rows[0]?.id), false);

    await saveSettings(a, (pref) => pref, { quiet_from: null, quiet_to: null });
    const pending = (
      await local.admin.query<{ out: { log_id: string }[] }>(
        'select public.pending_email_deliveries(100) as out',
      )
    ).rows[0]?.out ?? [];
    assert.equal(pending.some((item) => item.log_id === rows.rows[0]?.id), true);

    await local.admin.query('select public.mark_email_deliveries($1::jsonb)', [
      JSON.stringify([{ log_id: rows.rows[0]?.id, ok: false, defer: true, error: 'missing_resend_api_key' }]),
    ]);
    const deferred = await local.admin.query<{ status: string; attempts: number; next_retry_at: string }>(
      'select status, attempts, next_retry_at from notification_delivery_logs where id = $1',
      [rows.rows[0]?.id],
    );
    assert.equal(deferred.rows[0]?.status, 'queued');
    assert.equal(deferred.rows[0]?.attempts, 0);
    assert.ok(deferred.rows[0]?.next_retry_at);

    await local.admin.query(
      "update notification_delivery_logs set next_retry_at = now() - interval '1 minute' where id = $1",
      [rows.rows[0]?.id],
    );
    await local.admin.query('select public.pending_email_deliveries(100)');
    await local.admin.query('select public.mark_email_deliveries($1::jsonb)', [
      JSON.stringify([{ log_id: rows.rows[0]?.id, ok: true }]),
    ]);
    const sent = await local.admin.query<{ status: string; attempts: number }>(
      'select status, attempts from notification_delivery_logs where id = $1',
      [rows.rows[0]?.id],
    );
    assert.deepEqual(sent.rows[0], { status: 'sent', attempts: 1 });
  });

  it('hides in-app-off notifications, paginates, and only lets the owner mark or delete', async () => {
    const a = await member();
    const b = await member();
    await saveSettings(a, (pref) =>
      pref.category === 'followers' ? { ...pref, push: true, in_app: false, email: false } : pref,
    );
    await a.rpc('register_push_device', 'ExponentPushToken[phase9-test]', 'ios');
    await notify(a.id, 'followers', 'new_follower', { actor_id: b.id }, 'test:follow:1');

    assert.equal((await a.rows('select id from notifications where type = $1', ['new_follower'])).length, 0);
    const pushPending = (
      await local.admin.query<{ out: { log_id: string; type: string; unread_count: number }[] }>(
        'select public.pending_push_deliveries(100) as out',
      )
    ).rows[0]?.out ?? [];
    const push = pushPending.find((item) => item.type === 'new_follower');
    assert.ok(push);
    await local.admin.query('select public.mark_push_deliveries($1::jsonb)', [
      JSON.stringify([
        {
          log_id: push.log_id,
          ok: false,
          error: 'DeviceNotRegistered',
          bad_tokens: ['ExponentPushToken[phase9-test]'],
        },
      ]),
    ]);
    assert.equal(
      (await local.admin.query('select id from notification_devices where user_id = $1', [a.id])).rowCount,
      0,
    );

    for (let i = 0; i < 3; i++) {
      await notify(a.id, 'system', 'system_announcement', { title: `Update ${i}`, body: 'Hello' }, `test:sys:${i}`);
    }
    const page1 = await a.rpc<{ id: string }[]>('notifications_list', 2, 0);
    const page2 = await a.rpc<{ id: string }[]>('notifications_list', 2, 2);
    assert.equal(page1.length, 2);
    assert.ok(page2.length >= 1);
    assert.equal(page1.some((item) => page2.some((other) => other.id === item.id)), false);
    assert.ok((await a.rpc<number>('notification_unread_count')) >= 3);

    await b.rpc('mark_notification_read', page1[0]?.id);
    assert.ok((await a.rpc<number>('notification_unread_count')) >= 3);
    await a.rpc('mark_notification_read', page1[0]?.id);
    await b.rpc('delete_notification', page1[1]?.id);
    assert.equal((await a.rpc<{ id: string }[]>('notifications_list', 10, 0)).some((item) => item.id === page1[1]?.id), true);
    await a.rpc('delete_notification', page1[1]?.id);
    assert.equal((await a.rpc<{ id: string }[]>('notifications_list', 10, 0)).some((item) => item.id === page1[1]?.id), false);
    await a.rpc('mark_all_notifications_read');
    assert.equal(await a.rpc<number>('notification_unread_count'), 0);
  });

  it('suppresses muted chat notifications except mentions', async () => {
    const a = await member();
    const b = await member();
    await befriend(a, b);
    const chat = await a.rpc<string>('open_direct', b.id);
    await b.rpc('mute_conversation', chat, 24);
    await a.rpc('send_message', { conversation_id: chat, body: 'Quiet hello' });
    assert.equal(
      (await b.rows('select id from notifications where type = $1', ['message'])).length,
      0,
    );
    await a.rpc('send_message', { conversation_id: chat, body: 'Mention hello', mentions: [b.id] });
    assert.equal(
      (await b.rows('select id from notifications where type = $1', ['mention'])).length,
      1,
    );
    const settings = await b.rpc<Settings>('get_notification_settings');
    assert.equal(settings.muted_conversations.some((item) => item.id === chat), true);
  });
});

describe('call state, blocking, busy and history', () => {
  it('answers, ends, rejects non-participants, and records history', async () => {
    const a = await member();
    const b = await member();
    const outsider = await member();
    await befriend(a, b);
    const chat = await a.rpc<string>('open_direct', b.id);
    const call = await a.rpc<{ id: string; status: string }>('start_call', chat, 'voice');
    assert.equal(call.status, 'ringing');
    assert.equal((await b.rpc<{ id: string }[]>('incoming_calls')).some((item) => item.id === call.id), true);
    assert.equal(await failure(outsider.rpc('get_call', call.id)), 'not_found');
    assert.equal(await failure(outsider.rpc('answer_call', call.id)), 'not_found');
    assert.equal(await failure(outsider.rpc('end_call', call.id, 'ended')), 'not_found');
    assert.equal(await failure(a.rpc('start_call', chat, 'video')), 'busy');

    const answered = await b.rpc<{ status: string }>('answer_call', call.id);
    assert.equal(answered.status, 'active');
    await b.rpc('heartbeat_call', call.id);
    await a.rpc('end_call', call.id, 'ended');
    const history = await b.rpc<{ id: string; status: string; missed: boolean }[]>('call_history', 10, 0);
    assert.equal(history.find((item) => item.id === call.id)?.status, 'ended');
    assert.equal(history.find((item) => item.id === call.id)?.missed, false);
  });

  it('records caller cancellation and ring timeout as missed for waiting invitees only', async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await befriend(a, b);
    await befriend(a, c);
    await befriend(b, c);
    const group = await a.rpc<string>('create_group', { title: 'Austin weekend', member_ids: [b.id, c.id] });
    const call = await a.rpc<{ id: string }>('start_call', group, 'video');
    await b.rpc('reject_call', call.id);
    await local.admin.query(
      "update call_sessions set created_at = now() - interval '2 minutes' where id = $1",
      [call.id],
    );
    await a.rpc('call_history', 10, 0);
    const session = await local.admin.query<{ status: string }>(
      'select status from call_sessions where id = $1',
      [call.id],
    );
    assert.equal(session.rows[0]?.status, 'missed');
    assert.equal((await c.rows('select id from notifications where type = $1', ['call_missed'])).length, 1);
    assert.equal((await b.rows('select id from notifications where type = $1', ['call_missed'])).length, 0);
    const history = await c.rpc<{ id: string; missed: boolean }[]>('call_history', 10, 0);
    assert.equal(history.find((item) => item.id === call.id)?.missed, true);
  });

  it('blocks direct callers and excludes blocked or busy group invitees', async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await befriend(a, b);
    await befriend(a, c);
    await befriend(b, c);
    const direct = await a.rpc<string>('open_direct', b.id);
    const group = await a.rpc<string>('create_group', { title: 'Call test', member_ids: [b.id, c.id] });
    await b.rpc('block_user', a.id);
    assert.equal(await failure(a.rpc('start_call', direct, 'voice')), 'not_allowed');
    await b.rpc('unblock_user', a.id);
    await befriend(a, b);

    await local.admin.query(
      'insert into blocked_users (blocker_id, blocked_id) values ($1, $2) on conflict do nothing',
      [c.id, a.id],
    );
    const call = await a.rpc<{ id: string; participants: { user_id: string }[] }>('start_call', group, 'voice');
    assert.equal(call.participants.some((item) => item.user_id === c.id), false);
    assert.equal(call.participants.some((item) => item.user_id === b.id), true);
    await a.rpc('end_call', call.id, 'ended');
  });

  it('caps group calls at eight participants', async () => {
    const owner = await member();
    const friends: Person[] = [];
    for (let i = 0; i < 9; i++) {
      const friend = await member();
      await befriend(owner, friend);
      friends.push(friend);
    }
    const group = await owner.rpc<string>('create_group', {
      title: 'Big Austin crew',
      member_ids: friends.map((friend) => friend.id),
    });
    const call = await owner.rpc<{ id: string; participants: unknown[] }>('start_call', group, 'voice');
    assert.equal(call.participants.length, 8);
    await owner.rpc('end_call', call.id, 'ended');
  });

  it('stores notification locale and VoIP tokens for native call delivery', async () => {
    const a = await member();
    const b = await member();
    await befriend(a, b);
    await b.rpc('set_notification_locale', 'ur');
    assert.equal(await failure(b.rpc('set_notification_locale', 'fr')), 'invalid_locale:locale');
    const token = 'a'.repeat(64);
    await b.rpc('register_voip_token', token);
    await b.rpc('register_fcm_token', 'b'.repeat(64));
    const direct = await a.rpc<string>('open_direct', b.id);
    const call = await a.rpc<{ id: string }>('start_call', direct, 'video');
    const pending = await local.admin.query<{ pending: { locale: string; voip_tokens: string[]; actor_name: string }[] }>(
      'select pending_push_deliveries(100) as pending',
    );
    const item = pending.rows[0]?.pending.find((row) => row.voip_tokens?.includes(token)) as
      | { locale: string; voip_tokens: string[]; fcm_tokens: string[]; actor_name: string }
      | undefined;
    assert.equal(item?.locale, 'ur');
    assert.ok(item?.actor_name);
    assert.equal(item?.fcm_tokens.includes('b'.repeat(64)), true);
    await b.rpc('unregister_voip_token', token);
    const remaining = await local.admin.query(
      'select token from call_voip_tokens where token = $1',
      [token],
    );
    assert.equal(remaining.rows.length, 0);
    await a.rpc('end_call', call.id, 'ended');
  });
});
