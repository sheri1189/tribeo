/* Phase 5 acceptance against the cloud DB with throwaway demo users: realtime thread between two clients, appreciation
   rules, notification scheduling/preferences/quiet hours. Run: npm run test:thread */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });
let fails = 0, total = 0;
const check = (n: string, ok: boolean, x = '') => { total++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : x); if (!ok) fails++; };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, opts);
  const { client: pg } = await connect();
  const ids: string[] = [], cl: SupabaseClient[] = [];
  let circle = '';
  const tag = Date.now().toString(36);
  try {
    for (let i = 0; i < 3; i++) {
      const email = `demo_th${i}_${tag}@circlesync.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: `TH${i}`, is_demo: true } });
      if (error) throw error;
      ids.push(data.user.id);
      const c = createClient(URL_, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
      await c.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
      cl.push(c);
    }
    circle = (await pg.query(`insert into circles (name,status,started_at,video_unlocks_at,is_demo) values ('Thread test','online_phase',effective_now(),effective_now()+interval '30 days',true) returning id`)).rows[0].id;
    for (const id of ids.slice(0, 2)) await pg.query(`insert into circle_members (circle_id,user_id,status,accepted_at,joined_at) values ($1,$2,'active',effective_now(),effective_now())`, [circle, id]);

    console.log('thread');
    const got: string[] = [];
    const session = (await cl[1].auth.getSession()).data.session!;
    await cl[1].realtime.setAuth(session.access_token);
    let subscribed = false;
    const ch = cl[1].channel(`thread:${circle}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${circle}` }, (p) => got.push((p.new as { body: string }).body))
      // SUBSCRIBED only means the channel joined; the database listener reports ready with a later system message.
      .on('system', {}, (s: { status?: string }) => { if (s.status === 'ok') subscribed = true; })
      .subscribe();
    for (let i = 0; i < 40 && !subscribed; i++) await wait(250);
    check('realtime listener is ready', subscribed);
    const m = await cl[0].rpc('post_message', { p_circle: circle, p_body: 'Good morning, Circle!', p_kind: 'text' });
    check('member can post', !m.error, m.error?.message);
    for (let i = 0; i < 40 && got.length === 0; i++) await wait(250);
    check('second member receives it in realtime', got.includes('Good morning, Circle!'), JSON.stringify(got));
    await cl[1].removeChannel(ch);
    const id = (m.data as { id: string } | null)?.id as string;
    const reply = await cl[1].rpc('post_message', { p_circle: circle, p_body: 'Morning!', p_kind: 'text', p_reply_to: id });
    check('reply-to works', !reply.error && (reply.data as { reply_to: string }).reply_to === id, reply.error?.message);
    check('non-member cannot read the thread', ((await cl[2].from('circle_messages').select('id').eq('circle_id', circle)).data ?? []).length === 0);
    check('contact info blocked in thread before Day 10', !!(await cl[0].rpc('post_message', { p_circle: circle, p_body: 'text me on 0300 1234567', p_kind: 'text' })).error);
    check('cannot delete someone else\'s message', !!(await cl[1].rpc('delete_message', { p_id: id })).error);
    check('author can delete within 5 minutes', !(await cl[0].rpc('delete_message', { p_id: id })).error);

    console.log('appreciation');
    await pg.query('select generate_due_prompts($1)', [circle]);
    const prompt = (await pg.query('select id from daily_prompts where circle_id=$1 and day_number=1', [circle])).rows[0].id;
    const a = await cl[0].rpc('submit_response', { p_prompt: prompt, p_kind: 'text', p_body: 'A quiet cup of tea before anyone wakes up.' });
    const rid = (a.data as { id: string }).id;
    check('cannot appreciate before answering', !!(await cl[1].rpc('send_appreciation', { p_response: rid, p_note: 'Lovely.' })).error);
    await cl[1].rpc('submit_response', { p_prompt: prompt, p_kind: 'text', p_body: 'A long walk with no destination at all.' });
    check('can appreciate after answering', !(await cl[1].rpc('send_appreciation', { p_response: rid, p_note: 'That sounds so calm.' })).error);
    check('only one note per answer', !!(await cl[1].rpc('send_appreciation', { p_response: rid, p_note: 'Again' })).error);
    check('141 characters rejected', !!(await cl[1].rpc('send_appreciation', { p_response: rid, p_note: 'x'.repeat(141) })).error);
    const notes = (await cl[0].rpc('get_my_appreciation_notes')).data as { note: string }[];
    check('recipient sees the note', notes.length === 1 && notes[0].note === 'That sounds so calm.');
    check('outsider cannot read notes', ((await cl[2].from('appreciation_notes').select('id')).data ?? []).length === 0);

    console.log('notifications');
    const n1 = await cl[0].from('notifications').select('type').eq('type', 'appreciation');
    check('appreciation notification is in the inbox', (n1.data ?? []).length === 1);
    check('device token registers', !(await cl[0].rpc('register_device_token', { p_token: `ExponentPushToken[test-${tag}]`, p_platform: 'android' })).error);
    check('clients cannot run the dispatcher', !!(await cl[0].rpc('dispatch_notifications')).error);
    await pg.query('select schedule_prompt_notifications()');
    const pn = await pg.query(`select count(*)::int c from notifications where user_id = any($1) and type='prompt'`, [ids]);
    check('prompt notification scheduled once per member', pn.rows[0].c === 2, String(pn.rows[0].c));
    await pg.query('select schedule_prompt_notifications()');
    const pn2 = await pg.query(`select count(*)::int c from notifications where user_id = any($1) and type='prompt'`, [ids]);
    check('scheduling is idempotent', pn2.rows[0].c === 2);
    // quiet hours: a window covering "now" defers, a window that doesn't, delivers
    await pg.query(`update profiles set timezone='UTC', quiet_start=((effective_now() at time zone 'UTC') - interval '1 hour')::time, quiet_end=((effective_now() at time zone 'UTC') + interval '1 hour')::time where id=$1`, [ids[0]]);
    check('quiet hours detected', (await pg.query('select in_quiet_hours($1) q', [ids[0]])).rows[0].q === true);
    await pg.query(`update profiles set quiet_start=((effective_now() at time zone 'UTC') + interval '2 hours')::time, quiet_end=((effective_now() at time zone 'UTC') + interval '3 hours')::time where id=$1`, [ids[0]]);
    check('outside quiet hours', (await pg.query('select in_quiet_hours($1) q', [ids[0]])).rows[0].q === false);
  } finally {
    if (circle) await pg.query('delete from circles where id=$1', [circle]);
    await pg.query('delete from notifications where user_id = any($1)', [ids]);
    for (const id of ids) await admin.auth.admin.deleteUser(id);
    await pg.end();
  }
  console.log(fails ? `\n${fails} of ${total} failed` : `\nall ${total} checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
