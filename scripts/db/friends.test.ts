import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { startLocalDb, type LocalDb } from './local';
import { failure, onboard, person, type Person } from './helpers';

let local: LocalDb;
const email = (who: string) => `${who}@example.com`;
before(async () => {
  local = await startLocalDb();
});
after(async () => {
  await local.stop();
});

let n = 0;
async function member(): Promise<Person & { email: string }> {
  const address = email(`friend${n++}`);
  const p = await person(local, undefined, address);
  await onboard(local, p);
  return { ...p, email: address };
}
type Requests = { incoming: { id: string; user_id: string }[]; outgoing: unknown[] };
const notifications = (p: Person) => p.rows<{ type: string }>('select type from notifications order by created_at').then((r) => r.map((x) => x.type));

describe('friend requests', () => {
  it('goes from request to friendship once, with notifications', async () => {
    const a = await member();
    const b = await member();
    const id = await a.rpc<string>('send_friend_request', b.id, 'We both love hiking!');
    assert.equal(await failure(a.rpc('send_friend_request', b.id)), 'request_exists');
    assert.equal(await failure(b.rpc('send_friend_request', a.id)), 'request_exists');
    assert.equal((await b.rpc<Requests>('my_friend_requests')).incoming[0]?.id, id);
    assert.equal(await failure(a.rpc('respond_friend_request', id, true)), 'not_found');
    await b.rpc('respond_friend_request', id, true);
    assert.equal(await failure(b.rpc('respond_friend_request', id, true)), 'not_found');
    assert.equal((await a.rpc<unknown[]>('my_friends')).length, 1);
    assert.deepEqual(await notifications(b), ['friend_request']);
    assert.deepEqual(await notifications(a), ['friend_accepted']);
    await a.rpc('remove_friend', b.id);
    assert.equal((await b.rpc<unknown[]>('my_friends')).length, 0);
  });

  it('respects who may send requests', async () => {
    const a = await member();
    const b = await member();
    await local.admin.query("update user_preferences set who_can_request = 'friends_of_friends' where user_id = $1", [b.id]);
    assert.equal(await failure(a.rpc('send_friend_request', b.id)), 'not_allowed');
  });
});

describe('follows and blocks', () => {
  it('waits for approval when asked to', async () => {
    const a = await member();
    const b = await member();
    await local.admin.query("update user_preferences set who_can_follow = 'approval' where user_id = $1", [b.id]);
    assert.equal(await a.rpc('follow_user', b.id), 'pending');
    assert.equal((await b.rpc<unknown[]>('follow_list', b.id, 'requests')).length, 1);
    await b.rpc('respond_follow', a.id, true);
    assert.equal((await b.rpc<unknown[]>('follow_list', b.id, 'followers')).length, 1);
    assert.equal(await failure(a.rpc('follow_list', b.id, 'requests')), 'not_found');
  });

  it('cuts every tie when blocking', async () => {
    const a = await member();
    const b = await member();
    await b.rpc('respond_friend_request', await a.rpc('send_friend_request', b.id), true);
    await a.rpc('follow_user', b.id);
    await a.rpc('submit_report', { target_type: 'user', target_user_id: b.id, reason: 'spam', also_block: true });
    assert.equal((await a.rpc<unknown[]>('my_friends')).length, 0);
    assert.equal((await a.rpc<unknown[]>('blocked_list')).length, 1);
    assert.equal(await failure(b.rpc('send_friend_request', a.id)), 'not_found');
    assert.equal(await failure(b.rpc('follow_user', a.id)), 'not_found');
    assert.equal(await failure(b.rpc('get_profile', a.id)), 'not_found');
    await a.rpc('unblock_user', b.id);
    assert.equal(await failure(b.rpc('get_profile', a.id)), 'ok');
  });

  it('needs a reason for a report', async () => {
    const a = await member();
    const b = await member();
    assert.equal(await failure(a.rpc('submit_report', { target_type: 'user', target_user_id: b.id })), 'required:reason');
  });
});

describe('invitations', () => {
  it('works once, never for the sender, and not after expiry or revoke', async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    const invite = await a.rpc<{ id: string; token: string }>('create_invitation', { channel: 'link', recipient_name: 'Sofia' });
    assert.equal((await b.rows('select 1 from invitations')).length, 0);
    assert.equal((await b.rpc<{ state: string }>('invitation_preview', invite.token)).state, 'open');
    assert.equal(await failure(a.rpc('respond_invitation', invite.token, true)), 'not_found');
    await b.rpc('respond_invitation', invite.token, true);
    assert.equal(await failure(c.rpc('respond_invitation', invite.token, true)), 'expired');
    assert.equal((await a.rpc<unknown[]>('my_friends')).length, 1);

    const old = await a.rpc<{ id: string; token: string }>('create_invitation', { channel: 'sms' });
    await local.admin.query("update invitations set expires_at = now() - interval '1 minute' where id = $1", [old.id]);
    assert.equal(await failure(c.rpc('respond_invitation', old.token, true)), 'expired');
    const gone = await a.rpc<{ id: string; token: string }>('create_invitation', { channel: 'email' });
    await a.rpc('revoke_invitation', gone.id);
    assert.equal((await c.rpc<{ state: string }>('invitation_preview', gone.token)).state, 'revoked');
  });
});

describe('contacts', () => {
  it('matches only people who allow it', async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    const hash = (s: string) => createHash('sha256').update(s).digest('hex');
    await local.admin.query('update user_preferences set contact_discovery = (user_id = $1) where user_id in ($1, $2)', [b.id, c.id]);
    const found = await a.rpc<{ user_id: string }[]>('match_contacts', [hash(b.email), hash(c.email), hash('nobody@example.com')]);
    assert.deepEqual(found.map((f) => f.user_id), [b.id]);
    assert.equal(await failure(a.rpc('match_contacts', ['b@example.com'])), 'invalid:contacts');
    await a.rpc('delete_contacts');
    assert.equal((await a.rows('select 1 from imported_contacts')).length, 0);
  });
});
