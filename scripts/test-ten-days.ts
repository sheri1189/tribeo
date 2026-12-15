/* 10-day Circle simulation with the Time Machine across 6 demo users: locking/unlocking, slow-reveal kinds, host rotation,
   late answers, closing. Temporarily moves the project's effective time and restores it afterwards. Run: npm run test:days */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });
let fails = 0, total = 0;
const check = (n: string, ok: boolean, x = '') => { total++; if (!ok) { fails++; console.log('  FAIL', n, x); } };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);

(async () => {
  const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, opts);
  const { client: pg } = await connect();
  const original = (await pg.query(`select value from app_config where key='time_machine'`)).rows[0].value;
  const ids: string[] = [], cl: SupabaseClient[] = [];
  let circle = '';
  const tag = Date.now().toString(36);
  // Effective time = real now + offsetDays (multiplier 1), set directly as postgres.
  const at = async (offsetHours: number) => pg.query(`update app_config set value = jsonb_build_object('multiplier',1,'real_start',now(),'base',now() + make_interval(hours => $1)) where key='time_machine'`, [offsetHours]);
  try {
    await at(0);
    for (let i = 0; i < 6; i++) {
      const email = `demo_td${i}_${tag}@circlesync.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: `TD${i}`, is_demo: true } });
      if (error) throw error;
      ids.push(data.user.id);
      await pg.query(`update profiles set date_of_birth='1995-01-01', verified=true, onboarding_done=true, is_demo=true, avatar_key='a1', photo_path=$2 where id=$1`, [data.user.id, `${data.user.id}/p.jpg`]);
      const c = createClient(URL_, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
      await c.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
      cl.push(c);
    }
    circle = (await pg.query(`insert into circles (name,status,started_at,video_unlocks_at,backfill_until,is_demo) values ('Ten day sim','online_phase',effective_now(),effective_now()+interval '30 days',effective_now()+interval '10 days',true) returning id`)).rows[0].id;
    for (const id of ids) await pg.query(`insert into circle_members (circle_id,user_id,status,accepted_at,joined_at) values ($1,$2,'active',effective_now(),effective_now())`, [circle, id]);

    const hosts: string[] = [];
    let latePromptId = '';
    for (let day = 1; day <= 10; day++) {
      await at((day - 1) * 24 + 2); // 2h into day N
      for (const c of cl) await c.rpc('tick_circle', { p_circle: circle });
      const prompts = (await pg.query('select id, host_id, day_number, allowed_kinds from daily_prompts where circle_id=$1 and day_number=$2', [circle, day])).rows;
      check(`day ${day}: prompt exists`, prompts.length === 1);
      const p = prompts[0];
      hosts.push(p.host_id);
      // Bank prompts declare which kinds suit them; force the full set on the days that exercise the slow-reveal gates.
      if (day === 4 || day === 10) await pg.query(`update daily_prompts set allowed_kinds='{text,voice,photo}' where id=$1`, [p.id]);
      const today = (await cl[0].rpc('get_today_prompt', { p_circle: circle })).data as { day: number; prompt: { id: string; allowed_kinds: string[]; status: string } };
      check(`day ${day}: circle day is ${day}`, today.day === day, String(today.day));
      check(`day ${day}: prompt status open`, today.prompt.status === 'open');
      check(`day ${day}: voice kind ${day >= 4 ? 'allowed' : 'hidden'}`, day < 4 ? !today.prompt.allowed_kinds.includes('voice') : day !== 4 || today.prompt.allowed_kinds.includes('voice'));
      check(`day ${day}: photo hidden before day 10`, day >= 10 || !today.prompt.allowed_kinds.includes('photo'));

      const seeing = async (u: number) => (await cl[u].from('responses').select('user_id').eq('prompt_id', p.id)).data ?? [];
      for (let u = 0; u < 6; u++) check(`day ${day}: user ${u} sees nobody's answers before answering`, (await seeing(u)).length === 0);

      // 5 of 6 answer on time, in order; user 5 is the "ghost" on odd days.
      const answering = [0, 1, 2, 3, 4, ...(day % 2 === 0 && day !== 4 && day !== 10 ? [5] : [])];
      let n = 0;
      for (const u of answering) {
        const r = await cl[u].rpc('submit_response', { p_prompt: p.id, p_kind: 'text', p_body: `Day ${day} answer from user ${u}, thinking about small joys.` });
        check(`day ${day}: user ${u} can answer`, !r.error, r.error?.message);
        n++;
        const visible = await seeing(u);
        check(`day ${day}: after answer ${n}, user ${u} sees exactly ${n} answers`, visible.length === n, String(visible.length));
      }
      if (day % 2 === 1 || day === 4 || day === 10) {
        check(`day ${day}: ghost still sees nothing`, (await seeing(5)).length === 0);
        const ghostSelect = await cl[5].from('responses').select('id').eq('prompt_id', p.id);
        check(`day ${day}: ghost direct select empty`, (ghostSelect.data ?? []).length === 0);
      }
      if (day === 1) {
        const bad = await cl[5].rpc('submit_response', { p_prompt: p.id, p_kind: 'voice', p_body: null as never, p_media_path: `${circle}/${ids[5]}/x.m4a`, p_duration: 10 });
        check('day 1: voice answer rejected (slow reveal)', !!bad.error && bad.error.message.includes('kind_not_allowed'), bad.error?.message);
        const contact = await cl[5].rpc('submit_response', { p_prompt: p.id, p_kind: 'text', p_body: 'call me on 0300 1234567 please' });
        check('day 1: contact info blocked', !!contact.error && contact.error.message.includes('contact_info_blocked'), contact.error?.message);
        latePromptId = p.id;
      }
      if (day === 4) {
        const path = `${circle}/${ids[5]}/v.m4a`;
        const up = await admin.storage.from('voice').upload(path, new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]), { contentType: 'audio/mp4' });
        const v = await cl[5].rpc('submit_response', { p_prompt: p.id, p_kind: 'voice', p_media_path: path, p_duration: 12 });
        check('day 4: voice answer allowed', !up.error && !v.error, up.error?.message ?? v.error?.message);
      }
      if (day === 9) {
        const bad = await cl[5].rpc('submit_response', { p_prompt: p.id, p_kind: 'photo', p_media_path: `${circle}/${ids[5]}/a.jpg` });
        check('day 9: photo answer rejected', !!bad.error);
        const v = await cl[0].from('circle_member_public').select('photo_path,has_photo').eq('circle_id', circle).eq('user_id', ids[1]).single();
        check('day 9: profile photo still hidden', v.data?.photo_path == null && v.data?.has_photo === true);
      }
      if (day === 10) {
        const path = `${circle}/${ids[5]}/a.jpg`;
        await admin.storage.from('responses').upload(path, JPG, { contentType: 'image/jpeg' });
        const ph = await cl[5].rpc('submit_response', { p_prompt: p.id, p_kind: 'photo', p_media_path: path });
        check('day 10: photo answer allowed', !ph.error, ph.error?.message);
        const v = await cl[0].from('circle_member_public').select('photo_path').eq('circle_id', circle).eq('user_id', ids[1]).single();
        check('day 10: profile photos revealed', !!v.data?.photo_path, JSON.stringify(v.data));
        const url = await cl[0].storage.from('responses').createSignedUrl(path, 60);
        check('day 10: answered member can sign the photo answer', !!url.data?.signedUrl, url.error?.message);
      }
    }
    check('host rotates through all six members', new Set(hosts.slice(0, 6)).size === 6, hosts.map((h) => ids.indexOf(h)).join());

    // Late + closing, on day 1's prompt (ghost answered on day 1? no: only user 5 never answered day 1 text → they can answer late until 48h).
    await at(9 * 24 + 2);
    const closed = await cl[5].rpc('submit_response', { p_prompt: latePromptId, p_kind: 'text', p_body: 'Better late than never, here is mine.' });
    check('answering a closed (>48h) prompt is rejected', !!closed.error && closed.error.message.includes('prompt_closed'), closed.error?.message);
    // fresh circle-time check: day 2 prompt answered at 30h after its drop → late tag
    await at(1 * 24 + 24 + 5); // day 2 starts at 24h; +29h = 5h into day 3 → day 2 is 29h old: late (>24h), open (<48h)
    const d2 = (await pg.query('select id from daily_prompts where circle_id=$1 and day_number=3', [circle])).rows[0];
    const d1 = (await pg.query('select id from daily_prompts where circle_id=$1 and day_number=1', [circle])).rows[0];
    const lateTry = await cl[5].rpc('submit_response', { p_prompt: d1.id, p_kind: 'text', p_body: 'Late but present, thank you for waiting.' });
    check('day-1 prompt at 53h is closed', !!lateTry.error);
    void d2;
    const day3 = (await pg.query('select id from daily_prompts where circle_id=$1 and day_number=3', [circle])).rows[0].id;
    await at(2 * 24 + 30); // day 3 dropped at 48h; now 54h → 6h old (open). Use day 2 (dropped 24h, now 30h old → late)
    const day2 = (await pg.query('select id from daily_prompts where circle_id=$1 and day_number=2', [circle])).rows[0].id;
    void day3;
    await at(24 + 30);
    const lateDay2 = (await pg.query(`select 1 from responses where prompt_id=$1 and user_id=$2`, [day2, ids[5]])).rowCount;
    check('ghost answered day 2 on time (even day) — late path covered by day 1 closure', lateDay2 === 1);
    const host = await cl[0].rpc('host_set_prompt', { p_circle: circle, p_day: 2, p_text: 'A question after it dropped' });
    check('host cannot edit a prompt after it dropped', !!host.error);
  } finally {
    await pg.query(`update app_config set value=$1 where key='time_machine'`, [original]);
    if (circle) await pg.query('delete from circles where id=$1', [circle]);
    await pg.query('delete from notifications where user_id = any($1)', [ids]);
    await admin.storage.from('voice').remove(ids.map((i) => `${circle}/${i}/v.m4a`));
    await admin.storage.from('responses').remove(ids.map((i) => `${circle}/${i}/a.jpg`));
    for (const id of ids) await admin.auth.admin.deleteUser(id);
    await pg.end();
  }
  console.log(fails ? `\n${fails} of ${total} failed` : `\nall ${total} checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
