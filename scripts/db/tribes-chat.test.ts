import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
async function befriend(a: Person, b: Person) {
  await b.rpc('respond_friend_request', await a.rpc('send_friend_request', b.id), true);
}
type Tribe = { role: string | null; members: number; conversation_id: string | null; invitation_id: string | null; join_requests: { id: string }[]; requested: boolean };
type Message = { id: string; body: string | null; status: string | null; deleted: boolean; reactions: { emoji: string; count: number }[] };

describe('tribes', () => {
  it('adds friends only after they accept, and keeps private ones hidden', async () => {
    const owner = await member();
    const friend = await member();
    const stranger = await member();
    await befriend(owner, friend);
    const id = await owner.rpc<string>('create_tribe', { name: 'Austin Hikers', privacy: 'private', friend_ids: [friend.id, stranger.id] });
    assert.equal((await owner.rpc<Tribe>('get_tribe', id)).members, 1);
    assert.equal(await failure(stranger.rpc('get_tribe', id)), 'not_found');
    assert.equal(await failure(stranger.rpc('join_tribe', id)), 'not_found');
    const invite = (await friend.rpc<Tribe>('get_tribe', id)).invitation_id;
    await friend.rpc('respond_tribe_invitation', invite, true);
    assert.equal((await friend.rpc<Tribe>('get_tribe', id)).role, 'member');
    assert.equal(await failure(friend.rpc('invite_to_tribe', id, [stranger.id])), 'not_allowed');
    assert.equal(await failure(friend.rpc('update_tribe', id, { name: 'Mine now', privacy: 'public' })), 'not_allowed');
    assert.equal(await failure(owner.rpc('leave_tribe', id)), 'owner_cannot_leave');
    await owner.rpc('set_tribe_role', id, friend.id, 'owner');
    await owner.rpc('leave_tribe', id);
    assert.equal((await friend.rpc<Tribe>('get_tribe', id)).members, 1);
  });

  it('asks a moderator before someone joins a public Tribe', async () => {
    const owner = await member();
    const joiner = await member();
    const id = await owner.rpc<string>('create_tribe', { name: 'Board Game Night', privacy: 'public' });
    assert.equal(await joiner.rpc('join_tribe', id), 'requested');
    const [request] = (await owner.rpc<Tribe>('get_tribe', id)).join_requests;
    assert.equal(await failure(joiner.rpc('respond_tribe_invitation', request?.id, true)), 'not_found');
    await owner.rpc('respond_tribe_invitation', request?.id, true);
    const view = await joiner.rpc<Tribe>('get_tribe', id);
    assert.equal(view.role, 'member');
    assert.ok(view.conversation_id);
    await owner.rpc('remove_tribe_member', id, joiner.id);
    assert.equal(await failure(joiner.rpc('list_messages', view.conversation_id)), 'not_found');
  });
});

describe('messages', () => {
  it('delivers once, tracks reading, and deletes for everyone', async () => {
    const a = await member();
    const b = await member();
    const outsider = await member();
    await befriend(a, b);
    const chat = await a.rpc<string>('open_direct', b.id);
    assert.equal(await b.rpc('open_direct', a.id), chat);
    const client_id = randomUUID();
    const id = await a.rpc<string>('send_message', { conversation_id: chat, body: 'Coffee at 5?', client_id });
    assert.equal(await a.rpc('send_message', { conversation_id: chat, body: 'Coffee at 5?', client_id }), id);
    assert.equal((await a.rpc<Message[]>('list_messages', chat)).length, 1);
    assert.equal((await b.rpc<{ unread: number }[]>('my_conversations'))[0]?.unread, 1);
    await b.rpc('mark_read', chat);
    assert.equal((await a.rpc<Message[]>('list_messages', chat))[0]?.status, 'read');
    await b.rpc('react_to_message', id, '👍');
    assert.equal((await a.rpc<Message[]>('list_messages', chat))[0]?.reactions[0]?.count, 1);
    assert.equal(await failure(b.rpc('delete_message', id, true)), 'too_late');
    await a.rpc('delete_message', id, true);
    const [gone] = await b.rpc<Message[]>('list_messages', chat);
    assert.equal(gone?.deleted, true);
    assert.equal(gone?.body, null);
    assert.equal(await failure(outsider.rpc('list_messages', chat)), 'not_found');
    assert.equal((await outsider.rows('select 1 from messages')).length, 0);
  });

  it('stops strangers and blocked people from writing', async () => {
    const a = await member();
    const b = await member();
    assert.equal(await failure(a.rpc('open_direct', b.id)), 'not_allowed');
    await befriend(a, b);
    const chat = await a.rpc<string>('open_direct', b.id);
    await b.rpc('block_user', a.id);
    assert.equal(await failure(a.rpc('send_message', { conversation_id: chat, body: 'hi' })), 'not_allowed');
  });

  it('makes groups of at least three friends', async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await befriend(a, b);
    assert.equal(await failure(a.rpc('create_group', { title: 'Weekend plans', member_ids: [b.id] })), 'min_members:member_ids');
    assert.equal(await failure(a.rpc('create_group', { title: 'Weekend plans', member_ids: [b.id, c.id] })), 'not_allowed:member_ids');
    await befriend(a, c);
    const g = await a.rpc<string>('create_group', { title: 'Weekend plans', member_ids: [b.id, c.id] });
    assert.equal(await failure(b.rpc('set_group_member', g, c.id, 'remove')), 'not_allowed');
    await a.rpc('leave_group', g);
    const view = await b.rpc<{ my_role: string; members: unknown[] }>('get_conversation', g);
    assert.equal(view.members.length, 2);
    assert.equal(view.my_role, 'admin');
  });
});
