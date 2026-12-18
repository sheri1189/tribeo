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

describe('phase 10 settings, planner and safety', () => {
  it('saves and reads privacy settings with validation', async () => {
    const a = await member();
    const saved = await a.rpc<Record<string, unknown>>('save_privacy_settings', {
      profile_visibility: 'friends',
      who_can_message: 'nobody',
      show_online: false,
      availability_visibility: 'private',
    });
    assert.equal(saved.profile_visibility, 'friends');
    assert.equal(saved.who_can_message, 'nobody');
    assert.equal(saved.show_online, false);
    const read = await a.rpc<Record<string, unknown>>('get_privacy_settings');
    assert.equal(read.availability_visibility, 'private');
    assert.match(await failure(a.rpc('save_privacy_settings', { profile_visibility: 'aliens' })), /invalid/);
  });

  it('creates plans with reminders, shares friends plans and keeps history', async () => {
    const a = await member();
    const b = await member();
    await befriend(a, b);
    const future = new Date(Date.now() + 86400000).toISOString();
    const plan = await a.rpc<{ id: string }>('save_plan', {
      title: 'Gym then coffee', starts_at: future, place: 'Austin', visibility: 'friends', reminder_minutes: 60,
    });
    assert.ok(plan.id);
    const homeB = await b.rpc<{ friends_plans: { title: string }[] }>('planner_home');
    assert.equal(homeB.friends_plans.some((p) => p.title === 'Gym then coffee'), true);
    const homeA = await a.rpc<{ reminders: unknown[]; upcoming_plans: unknown[] }>('planner_home');
    assert.equal(homeA.upcoming_plans.length, 1);
    assert.equal(homeA.reminders.length, 1);
    await a.rpc('save_plan', {
      title: 'Old plan', starts_at: new Date(Date.now() - 3 * 86400000).toISOString(), visibility: 'private', reminder_minutes: 0,
    });
    const afterOld = await a.rpc<{ history: { title: string }[] }>('planner_home');
    assert.equal(afterOld.history.some((p) => p.title === 'Old plan'), true);
    assert.match(await failure(b.rpc('delete_plan', plan.id)), /not_found/);
    await a.rpc('delete_plan', plan.id);
    const afterDelete = await a.rpc<{ upcoming_plans: unknown[] }>('planner_home');
    assert.equal(afterDelete.upcoming_plans.length, 0);
  });

  it('saves availability and activities', async () => {
    const a = await member();
    await a.rpc('save_availability', {
      availability: { mon: ['evening'], sat: ['morning'] },
      availability_visibility: 'everyone',
    });
    const home = await a.rpc<{ availability: Record<string, string[]>; availability_visibility: string }>('planner_home');
    assert.deepEqual(home.availability.mon, ['evening']);
    assert.equal(home.availability_visibility, 'everyone');
    assert.match(await failure(a.rpc('save_activity', 'event', '00000000-0000-0000-0000-000000000000')), /not_found/);
    assert.match(await failure(a.rpc('save_activity', 'nope', a.id)), /invalid/);
  });

  it('submits appeals and support tickets and shows safety home', async () => {
    const a = await member();
    await a.rpc('submit_appeal', { message: 'Please review my restriction' });
    await a.rpc('submit_support', { category: 'bug', message: 'Planner button overlaps', app_version: '2.0.0', device: 'android' });
    const home = await a.rpc<{
      appeals: { status: string }[];
      support: { category: string; status: string }[];
      verification: { status: string };
      blocked_count: number;
    }>('safety_home');
    assert.equal(home.appeals.length, 1);
    assert.equal(home.appeals[0].status, 'open');
    assert.equal(home.support[0].category, 'bug');
    assert.equal(home.support[0].status, 'open');
    assert.equal(typeof home.verification.status, 'string');
    assert.equal(home.blocked_count, 0);
    assert.match(await failure(a.rpc('submit_support', { category: 'nope', message: 'x' })), /invalid/);
  });

  it('exports my data without secrets', async () => {
    const a = await member();
    await a.rpc('save_plan', {
      title: 'Export plan', starts_at: new Date(Date.now() + 86400000).toISOString(), visibility: 'private', reminder_minutes: 15,
    });
    const data = await a.rpc<Record<string, unknown>>('export_my_data');
    assert.ok(data.exported_at);
    assert.ok(Array.isArray(data.plans));
    assert.equal((data.plans as { title: string }[]).some((p) => p.title === 'Export plan'), true);
    const text = JSON.stringify(data).toLowerCase();
    assert.equal(text.includes('password'), false);
    assert.equal(text.includes('secret'), false);
  });
});
