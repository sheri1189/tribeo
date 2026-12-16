/* Circle formation lifecycle against the cloud DB (demo users, cleaned up afterwards):
   invite → accept → activation (online_phase, started_at, video_unlocks_at = +30d) → decline/expiry/dissolve rules. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });
let fails = 0;
const check = (n: string, ok: boolean, x = '') => { console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : x); if (!ok) fails++; };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

(async () => {
  const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, opts);
  const { client: pg } = await connect();
  const tag = Date.now().toString(36);
  const ids: string[] = [];
  const cl: SupabaseClient[] = [];
  const circles: string[] = [];
  try {
    const city = (await pg.query(`select id from cities where name='New York'`)).rows[0].id;
    for (let i = 0; i < 8; i++) {
      const email = `demo_cf${i}_${tag}@circlesync.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: `CF${i}`, is_demo: true } });
      if (error) throw error;
      ids.push(data.user.id);
      await pg.query(`update profiles set date_of_birth='1995-01-01', city_id=$2, verified=true, onboarding_done=true, interests='{coffee,books,travel,music,art}', goals='{friends}', languages='{en}', is_demo=true where id=$1`, [data.user.id, city]);
      await pg.query(`insert into match_pool (user_id, city_id) values ($1,$2)`, [data.user.id, city]);
      const c = createClient(URL_, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
      await c.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
      cl.push(c);
    }
    const cand = (await pg.query('select match_pool_candidates($1) as j', [city])).rows[0].j as { id: string }[];
    check('pool candidates exclude nobody eligible', ids.every((id) => cand.some((c) => c.id === id)), String(cand.length));

    const groupA = ids.slice(0, 6);
    const payload = [{ type: 'mixed', score: 0.7, minPair: 0.5, members: groupA.map((u) => ({ user_id: u, why_fit: 'You share coffee.', shared_interests: ['coffee'] })) }];
    const n = (await pg.query('select create_circles_from_groups($1,$2,null) as n', [city, JSON.stringify(payload)])).rows[0].n;
    check('one circle created from a group', n === 1);
    const circle = (await pg.query(`select c.id, c.status, c.invite_deadline from circles c join circle_members m on m.circle_id=c.id where m.user_id=$1 order by c.created_at desc limit 1`, [groupA[0]])).rows[0];
    circles.push(circle.id);
    check('circle is accepting with a ~48h deadline', circle.status === 'accepting' && !!circle.invite_deadline);
    const inv = await cl[0].rpc('get_my_circles');
    check('invitee sees the invite', (inv.data as { my_status: string }[])?.[0]?.my_status === 'invited');
    const out = await cl[7].rpc('get_circle_home', { p_circle: circle.id });
    check('non-member cannot open the circle', !!out.error);
    const notif = await cl[0].from('notifications').select('type').eq('type', 'circle_invite');
    check('invite notification delivered', (notif.data ?? []).length === 1);

    for (let i = 0; i < 4; i++) await cl[i].rpc('respond_to_circle_invite', { p_circle: circle.id, p_accept: true });
    let st = (await pg.query('select status from circles where id=$1', [circle.id])).rows[0].status;
    check('4 acceptances do not start the circle yet', st === 'accepting');
    const fifth = await cl[4].rpc('respond_to_circle_invite', { p_circle: circle.id, p_accept: true });
    check('5th acceptance activates it', !fifth.error, fifth.error?.message);
    const live = (await pg.query('select status, started_at, video_unlocks_at, backfill_until from circles where id=$1', [circle.id])).rows[0];
    check('status online_phase', live.status === 'online_phase');
    const days = (new Date(live.video_unlocks_at).getTime() - new Date(live.started_at).getTime()) / 864e5;
    check('video_unlocks_at = started_at + 30 days', Math.abs(days - 30) < 0.001, String(days));
    const prompts = (await pg.query('select day_number from daily_prompts where circle_id=$1 order by 1', [circle.id])).rows.map((r) => r.day_number);
    check('day-1 and day-2 prompts exist', prompts.join() === '1,2', prompts.join());
    const home = (await cl[0].rpc('get_circle_home', { p_circle: circle.id })).data as { circle: { day: number }; members: unknown[] };
    check('home shows day 1 and six members', home.circle.day === 1 && home.members.length === 6);
    check('late acceptance still allowed during backfill window', !(await cl[5].rpc('respond_to_circle_invite', { p_circle: circle.id, p_accept: true })).error);
    const gone = await cl[0].from('match_pool').select('user_id').eq('user_id', groupA[0]);
    check('accepted members leave the pool', (gone.data ?? []).length === 0);

    // decline path: a second circle of the remaining 2 + dissolve rule
    const sub = [ids[6], ids[7]];
    await pg.query('select create_circles_from_groups($1,$2,null)', [city, JSON.stringify([{ type: 'mixed', score: 0.5, minPair: 0.4, members: sub.map((u) => ({ user_id: u, why_fit: 'x', shared_interests: [] })) }])]);
    const c2 = (await pg.query(`select circle_id from circle_members where user_id=$1 and status='invited'`, [sub[0]])).rows[0].circle_id;
    circles.push(c2);
    const d = await cl[6].rpc('respond_to_circle_invite', { p_circle: c2, p_accept: false });
    check('decline accepted', !d.error, d.error?.message);
    const c2s = (await pg.query('select status from circles where id=$1', [c2])).rows[0].status;
    check('a circle with < 4 possible members dissolves', c2s === 'closed');
    const back = await pg.query('select priority, declines from match_pool where user_id=$1', [sub[0]]);
    check('decliner returns to pool with priority + decline count', back.rows[0]?.priority >= 1 && back.rows[0]?.declines === 1, JSON.stringify(back.rows));
    const again = await cl[6].rpc('respond_to_circle_invite', { p_circle: c2, p_accept: true });
    check('cannot respond twice / to a closed circle', !!again.error);
  } finally {
    for (const c of circles) await pg.query('delete from circles where id=$1', [c]);
    await pg.query('delete from notifications where user_id = any($1)', [ids]);
    for (const id of ids) await admin.auth.admin.deleteUser(id);
    await pg.end();
  }
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
