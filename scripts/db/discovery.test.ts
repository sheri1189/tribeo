import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startLocalDb, type LocalDb } from './local';
import { seedDemo } from './demo';
import { failure, onboard, person, type Person } from './helpers';

type Card = { user_id: string; first_name: string; age: number; distance_km: number | null; city: string; shared_interests: string[] };
let local: LocalDb;
let me: Person;
let ids: string[];
before(async () => {
  local = await startLocalDb();
  ids = await seedDemo(local);
  me = await person(local);
  await onboard(local, me);
});
after(async () => {
  await local.stop();
});

const feed = (filters: object = {}, exclude: string[] = []) => me.rpc<Card[]>('discover', filters, 20, exclude);
const names = async (filters: object = {}) => (await feed(filters)).map((c) => c.first_name).sort();

describe('discover', () => {
  it('shows people nearby inside the distance and age preferences, without private data', async () => {
    const cards = await feed();
    assert.deepEqual(cards.map((c) => c.first_name).sort(), ['Emily', 'Jake', 'Sofia']);
    for (const c of cards) {
      assert.equal(c.city, 'Austin');
      assert.doesNotMatch(JSON.stringify(c), /date_of_birth|latitude|address|last_name/);
    }
  });

  it('filters by gender and never repeats excluded people', async () => {
    assert.deepEqual(await names({ gender: 'man' }), ['Jake']);
    assert.equal((await feed({}, ids)).length, 0);
  });

  it('hides skipped people until undo, and saved people for good', async () => {
    const [first] = await feed();
    await me.rpc('record_interaction', first!.user_id, 'skipped', null);
    assert.ok(!(await feed()).some((c) => c.user_id === first!.user_id));
    const back = await me.rpc<Card>('undo_skip');
    assert.equal(back.user_id, first!.user_id);
    await me.rpc('record_interaction', first!.user_id, 'saved', null);
    assert.ok(!(await feed()).some((c) => c.user_id === first!.user_id));
    assert.equal((await me.rpc<unknown[]>('saved_people')).length, 1);
    await me.rpc('remove_saved', first!.user_id);
  });

  it('excludes blocked, opted-out and deactivated people', async () => {
    const [a, b, c] = await feed();
    await local.admin.query('insert into blocked_users (blocker_id, blocked_id) values ($1, $2)', [a!.user_id, me.id]);
    await local.admin.query('update user_preferences set discoverable = false where user_id = $1', [b!.user_id]);
    await local.admin.query("update user_profiles set status = 'deactivated' where user_id = $1", [c!.user_id]);
    assert.equal((await feed()).length, 0);
    assert.equal(await failure(me.rpc('get_profile', a!.user_id)), 'not_found');
  });
});
