import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startLocalDb, type LocalDb } from './local';
import { addPhoto, basics, failure, onboard, person, upload } from './helpers';
import { removeDemo, seedDemo } from './demo';

let local: LocalDb;
before(async () => {
  local = await startLocalDb();
});
after(async () => {
  await local.stop();
});

const one = async <T>(sql: string, args: unknown[] = []) => (await local.admin.query(sql, args)).rows[0] as T;
const all = async <T>(sql: string) => (await local.admin.query(sql)).rows as T[];

describe('locked down by default', () => {
  it('has RLS on every table', async () => {
    assert.deepEqual(await all("select tablename from pg_tables where schemaname = 'public' and not rowsecurity"), []);
  });

  it('lets no API role write a table directly, and anonymous users read nothing', async () => {
    const open = await all(`
      select t.tablename, r.role, p.priv from pg_tables t
      cross join (values ('anon'), ('authenticated')) r(role)
      cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
      where t.schemaname = 'public' and has_table_privilege(r.role, format('public.%I', t.tablename), p.priv)
        and not (r.role = 'authenticated' and p.priv = 'SELECT')`);
    assert.deepEqual(open, []);
  });

  it('lets anonymous users run no function of ours, and signed-in users no maintenance function', async () => {
    const anon = await all(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') and p.prolang <> (select oid from pg_language where lanname = 'c')`);
    // The one exception: an invitation link can be previewed before signing up.
    assert.deepEqual(anon.map((r) => (r as { proname: string }).proname), ['invitation_preview']);
    const r = await one<{ a: boolean; b: boolean }>(`select has_function_privilege('authenticated', 'private.purge_deleted_accounts()', 'execute') a,
      has_function_privilege('authenticated', 'private.advance(uuid,int)', 'execute') b`);
    assert.deepEqual(r, { a: false, b: false });
  });

  it('pins the search path of every security definer function', async () => {
    assert.deepEqual(await all(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosecdef and not coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%'`), []);
  });
});

describe('a new account', () => {
  it('gets a profile, preferences and recorded consents', async () => {
    const p = await person(local);
    const state = await p.rpc<Record<string, unknown>>('get_my_state');
    assert.equal(state.status, 'active');
    assert.equal(state.consented, true);
    assert.equal(state.onboarding_done, false);
  });

  it('without sign-up checkboxes (Google) must consent first', async () => {
    const p = await person(local, { full_name: 'Sam Lee Carter' });
    assert.equal((await p.rpc<{ consented: boolean; first_name: string }>('get_my_state')).consented, false);
    assert.equal((await p.rpc<{ first_name: string }>('get_my_state')).first_name, 'Sam');
    await p.rpc('accept_consents', '2026-12');
    assert.equal((await p.rpc<{ consented: boolean }>('get_my_state')).consented, true);
  });

  it('cannot see or change anybody else', async () => {
    const a = await person(local);
    const b = await person(local);
    await onboard(local, b);
    for (const table of ['user_profiles', 'user_private', 'user_locations', 'user_photos', 'user_preferences']) {
      assert.deepEqual(await a.rows(`select * from public.${table} where user_id = $1`, [b.id]), [], table);
    }
    assert.match(await failure(a.rows('update public.user_profiles set status = $1', ['banned'])), /permission denied/);
    assert.match(await failure(a.rows('insert into public.user_roles (user_id, role) values ($1, $2)', [a.id, 'admin'])), /permission denied/);
  });
});

describe('onboarding', () => {
  it('validates the basics on the server', async () => {
    const p = await person(local);
    const save = (over: Record<string, unknown>) => failure(p.rpc('save_basics', basics(over)));
    assert.equal(await save({ date_of_birth: '2012-01-01' }), 'under_18:date_of_birth');
    assert.equal(await save({ first_name: 'A' }), 'invalid:first_name');
    assert.equal(await save({ first_name: 'R2D2' }), 'invalid:first_name');
    assert.equal(await save({ username: 'no spaces' }), 'invalid:username');
    assert.equal(await save({ gender: 'x' }), 'invalid:gender');
    assert.equal(await save({ bio: 'x'.repeat(281) }), 'invalid:bio');
    assert.equal(await save({ first_name: "عائشہ", last_name: "O'Neil-Smith" }), 'ok');
  });

  it('keeps usernames unique without regard to case', async () => {
    const a = await person(local);
    const b = await person(local);
    await a.rpc('save_basics', basics({ username: 'taken.name' }));
    assert.equal(await b.rpc('check_username', 'Taken.Name'), false);
    assert.equal(await a.rpc('check_username', 'taken.name'), true);
    assert.equal(await failure(b.rpc('save_basics', basics({ username: 'TAKEN.NAME' }))), 'taken:username');
  });

  it('requires two photos, allows six, and only your own files', async () => {
    const p = await person(local);
    const other = await person(local);
    await addPhoto(p);
    assert.equal(await failure(p.rpc('finish_photos')), 'min_photos:photos');
    const stolen = await upload(other, 'photos');
    assert.equal(await failure(p.rpc('add_photo', stolen, stolen)), 'invalid:photo');
    assert.match(await failure(upload(p, 'photos', `${other.id}/x.jpg`)), /row-level security/);
    for (let i = 0; i < 5; i++) await addPhoto(p);
    assert.equal(await failure(addPhoto(p)), 'max_photos:photos');
    assert.equal(await failure(p.rpc('finish_photos')), 'ok');
  });

  it('reorders and deletes photos, keeping positions continuous', async () => {
    const p = await person(local);
    await onboard(local, p);
    await addPhoto(p);
    const order = async () => (await p.rows<{ id: string; position: number }>('select id, position from public.user_photos order by position'));
    const ids = (await order()).map((r) => r.id);
    await p.rpc('reorder_photos', [ids[2], ids[0], ids[1]]);
    assert.deepEqual((await order()).map((r) => r.id), [ids[2], ids[0], ids[1]]);
    assert.equal(await failure(p.rpc('reorder_photos', [ids[0], ids[0], ids[0]])), 'invalid:photos');
    await p.rpc('delete_photo', ids[2]);
    assert.deepEqual((await order()).map((r) => r.position), [0, 1]);
    assert.equal(await failure(p.rpc('delete_photo', ids[0])), 'min_photos:photos');
  });

  it('enforces interests, languages and preference limits', async () => {
    const p = await person(local);
    const ids = (await all<{ id: string }>('select id from interests limit 21')).map((r) => r.id);
    assert.equal(await failure(p.rpc('save_interests', ids.slice(0, 2), [])), 'min_interests:interests');
    assert.equal(await failure(p.rpc('save_interests', ids, [])), 'invalid:interests');
    assert.equal(await failure(p.rpc('save_interests', ids.slice(0, 2), ['vintage cameras'])), 'ok');
    assert.equal(await failure(p.rpc('save_lifestyle', { languages: [] })), 'required:languages');
    assert.equal(await failure(p.rpc('save_preferences', { age_min: 40, age_max: 20 })), 'invalid:preferences');
  });

  it('names what is missing, and completes once everything is there', async () => {
    const p = await person(local);
    assert.equal(await failure(p.rpc('complete_onboarding')), 'incomplete:basics,photos,location,interests,lifestyle');
    await onboard(local, p);
    assert.equal((await p.rpc<{ onboarding_done: boolean }>('get_my_state')).onboarding_done, true);
    const data = await p.rpc<{ photos: unknown[]; location: { city: string }; age: number }>('get_my_onboarding');
    assert.equal(data.photos.length, 2);
    assert.equal(data.location.city, 'Austin');
    assert.ok(data.age >= 18);
  });

  it('stores only a rounded location for distance', async () => {
    const p = await person(local);
    await onboard(local, p);
    const l = await one<{ approx_latitude: number; approx_longitude: number }>('select approx_latitude, approx_longitude from user_locations where user_id = $1', [p.id]);
    assert.deepEqual(l, { approx_latitude: 30.27, approx_longitude: -97.74 });
  });
});

describe('photos and selfies', () => {
  const sees = async (viewer: Awaited<ReturnType<typeof person>>, owner: string, bucket: string) =>
    (await viewer.rows('select name from storage.objects where bucket_id = $1 and name like $2', [bucket, `${owner}/%`])).length;

  it('follow blocking and profile visibility', async () => {
    const owner = await person(local);
    const viewer = await person(local);
    await onboard(local, owner);
    assert.ok((await sees(viewer, owner.id, 'photos')) > 0);
    await local.admin.query("update user_preferences set profile_visibility = 'friends' where user_id = $1", [owner.id]);
    assert.equal(await sees(viewer, owner.id, 'photos'), 0);
    await local.admin.query('insert into friendships values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid))', [owner.id, viewer.id]);
    assert.ok((await sees(viewer, owner.id, 'photos')) > 0);
    await local.admin.query('insert into blocked_users (blocker_id, blocked_id) values ($1, $2)', [owner.id, viewer.id]);
    assert.equal(await sees(viewer, owner.id, 'photos'), 0);
  });

  it('never show a selfie to another user', async () => {
    const owner = await person(local);
    const viewer = await person(local);
    await onboard(local, owner);
    await owner.rpc('submit_verification', await upload(owner, 'selfies'));
    assert.equal(await sees(viewer, owner.id, 'selfies'), 0);
    assert.equal(await sees(owner, owner.id, 'selfies'), 1);
    await local.admin.query("insert into user_roles (user_id, role) values ($1, 'moderator')", [viewer.id]);
    assert.equal(await sees(viewer, owner.id, 'selfies'), 1);
  });
});

describe('leaving', () => {
  it('blocks a deactivated account until it is reactivated', async () => {
    const p = await person(local);
    await p.rpc('deactivate_account', 'break', null);
    assert.equal(await failure(p.rpc('save_basics', basics())), 'account_inactive');
    await p.rpc('reactivate_account');
    assert.equal(await failure(p.rpc('save_basics', basics())), 'ok');
  });

  it('does not let a banned user reactivate', async () => {
    const p = await person(local);
    await local.admin.query("update user_profiles set status = 'banned' where user_id = $1", [p.id]);
    assert.equal(await failure(p.rpc('reactivate_account')), 'account_inactive');
  });

  it('erases an account and all its data 30 days after the request', async () => {
    const p = await person(local);
    await onboard(local, p);
    await p.rpc('request_account_deletion');
    await local.admin.query('select private.purge_deleted_accounts()');
    assert.ok(await one('select 1 from auth.users where id = $1', [p.id]));
    await local.admin.query("update user_profiles set deletion_requested_at = now() - interval '31 days' where user_id = $1", [p.id]);
    await local.admin.query('select private.purge_deleted_accounts()');
    for (const t of ['user_profiles', 'user_photos', 'user_locations', 'consents']) {
      assert.equal((await one<{ n: number }>(`select count(*)::int n from ${t} where user_id = $1`, [p.id])).n, 0, t);
    }
  });
});

describe('database guarantees', () => {
  it('allows one open friend request per pair', async () => {
    const a = await person(local);
    const b = await person(local);
    await local.admin.query('insert into friend_requests (sender_id, recipient_id) values ($1, $2)', [a.id, b.id]);
    await assert.rejects(local.admin.query('insert into friend_requests (sender_id, recipient_id) values ($1, $2)', [b.id, a.id]), /friend_requests_one_open/);
  });

  it('cannot overbook an event', async () => {
    const a = await person(local);
    await local.admin.query(`insert into events (creator_id, title, category_id, description, starts_at, ends_at, registration_closes_at, venue_name, latitude, longitude, total_seats)
      select $1, 'Seats', id, 'x', now() + interval '1 day', now() + interval '2 days', now() + interval '1 day', 'Ground', 31.5, 74.3, 1 from categories where kind = 'event' limit 1`, [a.id]);
    await assert.rejects(local.admin.query('update events set confirmed_count = 2 where creator_id = $1', [a.id]), /events_seats/);
  });
});

describe('demo data', () => {
  it('creates fully onboarded demo people and removes every trace', async () => {
    const before = await one<{ n: number }>('select count(*)::int n from user_profiles');
    const ids = await seedDemo(local);
    const done = await one<{ n: number }>('select count(*)::int n from user_profiles where user_id = any($1) and onboarding_completed_at is not null', [ids]);
    assert.equal(done.n, ids.length);
    assert.equal(await removeDemo(local), ids.length);
    const after = await one<{ n: number }>('select count(*)::int n from user_profiles');
    assert.equal(after.n, before.n);
  });
});

describe('the exact payloads the onboarding screens send', () => {
  it('are accepted and read back unchanged', async () => {
    const p = await person(local);
    await p.rpc('save_basics', { ...basics(), pronouns: '', bio: '', occupation: '', education: '', relationship_status: '', show_relationship: false, hometown: '' });
    const city = await one<{ id: string; country_code: string }>("select id, country_code from cities where name = 'Austin'");
    await p.rpc('save_location', { country_code: city.country_code, city_id: city.id, area: '', address: '', latitude: null, longitude: null, max_distance_km: 40 });
    const ids = (await all<{ id: string }>('select id from interests order by slug limit 3')).map((r) => r.id);
    await p.rpc('save_interests', ids, ['Restoring cameras']);
    const lifestyle = {
      activities: ['board_games'], indoor_outdoor: 'both', weekend: ['friends'], weekend_text: '', meetup_types: ['coffee'], availability: { mon: ['evening'] },
      professional: ['ai'], professional_text: '', social_energy: 50, smoking: '', drinking: '', languages: [{ code: 'ur', proficiency: 'native' }],
    };
    await p.rpc('save_lifestyle', lifestyle);
    type Saved = { preferences: Record<string, unknown>; lifestyle: Record<string, unknown>; location: { latitude: number | null } };
    const before = await p.rpc<Saved>('get_my_onboarding');
    await p.rpc('save_preferences', { ...before.preferences, preferred_interest_ids: ids.slice(0, 1), age_min: 18, age_max: 65 });
    const after = await p.rpc<Saved>('get_my_onboarding');
    assert.equal(after.preferences.max_distance_km, 40);
    assert.equal(after.preferences.age_max, 65);
    assert.deepEqual(after.preferences.preferred_interest_ids, ids.slice(0, 1));
    assert.deepEqual(after.lifestyle.availability, { mon: ['evening'] });
    assert.deepEqual(after.lifestyle.activities, ['board_games']);
    assert.equal(after.location.latitude, null);
  });
});
