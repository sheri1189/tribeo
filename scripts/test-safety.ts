/* Phase 6 acceptance against the cloud DB with throwaway demo users: flagged content disappears and is queued, blocking
   works both ways, admin can resolve reports and ban. Run: npm run test:safety */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });
let fails = 0, total = 0;
const check = (n: string, ok: boolean, x = '') => { total++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : x); if (!ok) fails++; };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
type Q = { id: string; target_id: string; reason: string };

(async () => {
  const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, opts);
  const { client: pg } = await connect();
  const ids: string[] = [], cl: SupabaseClient[] = [];
  let circle = '';
  const tag = Date.now().toString(36);
  try {
    // 0,1,2 members; 3 moderator; 4 outsider
    for (let i = 0; i < 5; i++) {
      const email = `demo_sf${i}_${tag}@circlesync.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: `SF${i}`, is_demo: true } });
      if (error) throw error;
      ids.push(data.user.id);
      const c = createClient(URL_, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
      await c.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
      cl.push(c);
    }
    await pg.query(`update profiles set role='moderator' where id=$1`, [ids[3]]);
    circle = (await pg.query(`insert into circles (name,status,started_at,video_unlocks_at,is_demo) values ('Safety test','online_phase',effective_now(),effective_now()+interval '30 days',true) returning id`)).rows[0].id;
    for (const id of ids.slice(0, 3)) await pg.query(`insert into circle_members (circle_id,user_id,status,accepted_at,joined_at) values ($1,$2,'active',effective_now(),effective_now())`, [circle, id]);
    const post = async (i: number, body: string) => (await cl[i].rpc('post_message', { p_circle: circle, p_body: body, p_kind: 'text' }));
    const sees = async (i: number, id: string) => ((await cl[i].from('circle_messages').select('id').eq('id', id)).data ?? []).length === 1;
    const queue = async () => ((await cl[3].rpc('admin_list_reports', { p_status: 'open' })).data ?? []) as Q[];
    const mid = (r: { data: unknown }) => (r.data as { id: string }).id;

    console.log('screening');
    const bad = await post(0, 'you absolute bitch');
    check('abusive message is accepted but held', !bad.error && (bad.data as { moderation: string }).moderation === 'flagged', bad.error?.message);
    check('held message is hidden from others', !(await sees(1, mid(bad))));
    check('held message is in the admin queue', (await queue()).some((r) => r.target_id === mid(bad) && r.reason === 'auto_moderation'));

    console.log('reports');
    const m = mid(await post(0, 'Anyone up for a walk?'));
    check('outsider cannot report circle content', !!(await cl[4].rpc('report_content', { p_target_user: ids[0], p_target_type: 'message', p_target_id: m, p_reason: 'other' })).error);
    check('member can report', !(await cl[1].rpc('report_content', { p_target_user: ids[0], p_target_type: 'message', p_target_id: m, p_reason: 'harassment' })).error);
    check('reported message disappears', !(await sees(2, m)));
    check('normal users cannot read the queue', !!(await cl[1].rpc('admin_list_reports', { p_status: 'open' })).error);
    const report = (await queue()).find((r) => r.target_id === m)!;
    check('admin can dismiss', !(await cl[3].rpc('admin_resolve_report', { p_id: report.id, p_action: 'dismiss' })).error);
    check('dismissed content comes back', await sees(2, m));
    check('a report cannot be resolved twice', !!(await cl[3].rpc('admin_resolve_report', { p_id: report.id, p_action: 'ban' })).error);

    console.log('blocking');
    const mine = mid(await post(1, 'Hello from one'));
    await cl[0].rpc('block_user', { p_user: ids[1] });
    check('blocker no longer sees blocked', !(await sees(0, mine)));
    check('blocked no longer sees blocker', !(await sees(1, m)));
    const members = async (i: number) => ((await cl[i].rpc('get_circle_home', { p_circle: circle })).data as { members: { user_id: string }[] }).members.map((x) => x.user_id);
    check('both vanish from each other\'s member list', !(await members(0)).includes(ids[1]) && !(await members(1)).includes(ids[0]));
    check('third member still sees both', (await members(2)).length === 3);
    check('block list has one entry', ((await cl[0].rpc('get_my_blocks')).data as unknown[]).length === 1);
    await cl[0].rpc('unblock_user', { p_user: ids[1] });
    check('unblock restores visibility', await sees(0, mine));

    console.log('trusted contacts');
    const add = (name: string, phone: string) => cl[0].from('trusted_contacts').insert({ user_id: ids[0], name, phone });
    check('contact saves', !(await add('Mom', '+923001234567')).error);
    check('bad number rejected', !!(await add('X', '12')).error);
    await add('Dad', '+923001234568'); await add('Sis', '+923001234569');
    check('fourth contact rejected', !!(await add('Bro', '+923001234560')).error);
    check('others cannot read contacts', ((await cl[1].from('trusted_contacts').select('id')).data ?? []).length === 0);

    console.log('exit and sanctions');
    check('pause', !(await cl[2].rpc('pause_membership', { p_circle: circle, p_days: 7 })).error);
    check('resume', !(await cl[2].rpc('resume_membership', { p_circle: circle })).error);
    check('leave', !(await cl[2].rpc('leave_circle', { p_circle: circle })).error);
    check('left member cannot post', !!(await post(2, 'still here?')).error);
    check('normal users cannot ban', !!(await cl[1].rpc('admin_set_user_status', { p_user: ids[0], p_action: 'ban' })).error);
    await cl[3].rpc('admin_set_user_status', { p_user: ids[1], p_action: 'suspend' });
    check('suspended user cannot post', !!(await post(1, 'hello')).error);
    await pg.query(`update profiles set suspended_until = effective_now() - interval '1 minute' where id=$1`, [ids[1]]);
    await pg.query('select lift_suspensions()');
    check('suspension lifts itself', !(await post(1, 'back again')).error);
    const held = (await queue()).find((r) => r.target_id === mid(bad))!;
    check('admin ban from the queue', !(await cl[3].rpc('admin_resolve_report', { p_id: held.id, p_action: 'ban' })).error);
    check('banned user cannot post', !!(await post(0, 'hi')).error);
  } finally {
    if (ids.length) await pg.query('delete from reports where target_user = any($1) or reporter = any($1)', [ids]);
    if (ids.length) await pg.query('delete from moderation_events where user_id = any($1)', [ids]);
    if (circle) await pg.query('delete from circles where id=$1', [circle]);
    for (const id of ids) await admin.auth.admin.deleteUser(id);
    await pg.end();
  }
  console.log(`\n${total - fails}/${total} checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
