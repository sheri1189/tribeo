/* Integration test of security-critical DB rules against the cloud project.
   Creates users demo_rls_*@circlesync.test (is_demo) + one demo circle, asserts, then cleans up. Uses the secret key
   ONLY here (local script). Run: npm run test:rls */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { connect } from './_db';
import { config } from 'dotenv';
import path from 'node:path';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const PUB = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;
const PASSWORD = 'Rls-Test-Pass-1!';
let failures = 0, passes = 0;
function check(name: string, ok: boolean, extra = '') {
  if (ok) { passes++; console.log('  ok  ', name); } else { failures++; console.log('  FAIL', name, extra); }
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

async function main() {
  const admin = createClient(URL_, SECRET, opts);
  const { client: pg } = await connect();
  const tag = Date.now().toString(36);
  const names = ['a', 'b', 'c', 'd'];
  const ids: Record<string, string> = {};
  const clients: Record<string, SupabaseClient> = {};
  for (const n of names) {
    const email = `demo_rls_${n}_${tag}@circlesync.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { first_name: n.toUpperCase(), is_demo: true } });
    if (error) throw error;
    ids[n] = data.user.id;
    const c = createClient(URL_, PUB, opts);
    const { error: e2 } = await c.auth.signInWithPassword({ email, password: PASSWORD });
    if (e2) throw e2;
    clients[n] = c;
  }
  let circleId = '';
  try {
    const circ = await pg.query(`insert into circles (name, status, started_at, video_unlocks_at, is_demo) values ('RLS test', 'online_phase', effective_now(), effective_now() + interval '30 days', true) returning id`);
    circleId = circ.rows[0].id;
    for (const n of ['a', 'b', 'c']) await pg.query(`insert into circle_members (circle_id, user_id, status, accepted_at, joined_at) values ($1,$2,'active', effective_now(), effective_now())`, [circleId, ids[n]]);
    await pg.query('select generate_due_prompts($1)', [circleId]);
    const pr = await pg.query('select id, day_number from daily_prompts where circle_id=$1 order by day_number', [circleId]);
    check('prompts generated for day 1 and tomorrow', pr.rowCount === 2, `got ${pr.rowCount}`);
    const day1 = pr.rows[0].id;
    await pg.query(`update profiles set photo_path = $2 where id = $1`, [ids.b, `${ids.b}/p.jpg`]);

    console.log('answers hidden until answered');
    const sel = async (u: string) => (await clients[u].from('responses').select('id,user_id').eq('prompt_id', day1)).data ?? [];
    check('B sees nothing before anyone answers', (await sel('b')).length === 0);
    const ra = await clients.a.rpc('submit_response', { p_prompt: day1, p_kind: 'text', p_body: 'Coffee on the balcony makes my week.' });
    check('A can submit via RPC', !ra.error, ra.error?.message);
    check('A sees own answer', (await sel('a')).length === 1);
    check('B (not yet answered) cannot see A\'s answer', (await sel('b')).length === 0);
    check('C (not yet answered) cannot see A\'s answer', (await sel('c')).length === 0);
    check('D (outsider) cannot see anything', (await sel('d')).length === 0);
    const rb = await clients.b.rpc('submit_response', { p_prompt: day1, p_kind: 'text', p_body: 'Long walks and chai at sunset.' });
    check('B can submit', !rb.error, rb.error?.message);
    check('B now sees A and own', (await sel('b')).length === 2);
    check('C still cannot see others', (await sel('c')).length === 0);
    check('D still sees nothing', (await sel('d')).length === 0);
    const dup = await clients.b.rpc('submit_response', { p_prompt: day1, p_kind: 'text', p_body: 'Second try, should not overwrite.' });
    check('second submission is rejected', !!dup.error);
    const rd = await clients.d.rpc('submit_response', { p_prompt: day1, p_kind: 'text', p_body: 'I should not get in here at all.' });
    check('outsider cannot submit', !!rd.error);

    console.log('direct writes are blocked');
    const ins = await clients.c.from('responses').insert({ prompt_id: day1, circle_id: circleId, user_id: ids.c, kind: 'text', body: 'sneaky insert' });
    check('client cannot insert into responses', !!ins.error);
    const esc = await clients.c.from('profiles').update({ role: 'admin', verified: true, strikes: -5 }).eq('id', ids.c);
    const { rows: [prof] } = await pg.query('select role, verified, strikes from profiles where id=$1', [ids.c]);
    check('client cannot escalate role / verified', prof.role === 'user' && prof.verified === false, JSON.stringify({ err: esc.error?.message, prof }));
    const tm = await clients.c.rpc('admin_set_time_multiplier', { p_multiplier: 720 });
    check('non-admin cannot change the time machine', !!tm.error);
    const cfg = await clients.c.from('app_config').update({ value: { multiplier: 1 } }).eq('key', 'time_machine').select();
    check('client cannot write app_config', !!cfg.error || (cfg.data ?? []).length === 0);

    console.log('privacy & isolation');
    const tomorrow = pr.rows[1].id;
    const fut = await clients.a.from('daily_prompts').select('id').eq('id', tomorrow);
    check("tomorrow's prompt is invisible before it drops", (fut.data ?? []).length === 0);
    const out = await clients.d.from('circle_members').select('user_id').eq('circle_id', circleId);
    check('outsider cannot list circle members', (out.data ?? []).length === 0);
    const others = await clients.a.from('profiles').select('id').neq('id', ids.a);
    check('profiles of other users are not readable directly', (others.data ?? []).length === 0);
    const view = await clients.a.from('circle_member_public').select('user_id,photo_path,has_photo').eq('circle_id', circleId).eq('user_id', ids.b);
    check('photo is hidden before the reveal day', view.data?.[0]?.photo_path == null && view.data?.[0]?.has_photo === true, JSON.stringify(view.data));
    const anon = createClient(URL_, PUB, opts);
    const an = await anon.from('responses').select('id').limit(1);
    check('anonymous cannot read responses', !!an.error || (an.data ?? []).length === 0);
    const dm = await clients.d.from('circle_messages').select('id').eq('circle_id', circleId);
    check('outsider cannot read the thread', (dm.data ?? []).length === 0);
    const sm = await clients.d.rpc('post_message', { p_circle: circleId, p_body: 'hello from outside the circle', p_kind: 'text' });
    check('outsider cannot post to the thread', !!sm.error);

    console.log('blocking');
    const bl = await clients.a.rpc('block_user', { p_user: ids.b });
    check('A can block B', !bl.error, bl.error?.message);
    const view2 = await clients.b.from('circle_member_public').select('user_id').eq('circle_id', circleId).eq('user_id', ids.a);
    check('B no longer sees A in the member list', (view2.data ?? []).length === 0, JSON.stringify(view2.data));
    const sel2 = await clients.b.from('responses').select('user_id').eq('prompt_id', day1).eq('user_id', ids.a);
    check("B no longer sees A's answers", (sel2.data ?? []).length === 0, JSON.stringify(sel2.data));
  } finally {
    if (circleId) await pg.query('delete from circles where id=$1', [circleId]);
    for (const n of names) await admin.auth.admin.deleteUser(ids[n]);
    await pg.end();
  }
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
