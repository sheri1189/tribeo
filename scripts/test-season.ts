/* Phase 7 acceptance against the cloud DB with throwaway demo users: health/nudges/seat release, video gate, season vote,
   all 8 weeks with votes, check-ins, decks and reflections, SOS. Run: npm run test:season */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });
let fails = 0, total = 0;
const check = (n: string, ok: boolean, x = '') => { total++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : x); if (!ok) fails++; };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
type Meetup = { status: string; options: { id: string; cafe_name: string | null }[]; scheduled_at: string | null; deck: { cards: { intensity: number }[] } | null; checked_in: boolean; check_in_open: boolean };
type Season = { status: string; eligible: boolean; yes: number; weeks: { id: string; week: number; status: string }[] };

(async () => {
  const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, opts);
  const { client: pg } = await connect();
  const ids: string[] = [], cl: SupabaseClient[] = [];
  let circle = '';
  const tag = Date.now().toString(36);
  try {
    const city = (await pg.query(`select id from cities where name='New York' limit 1`)).rows[0].id;
    for (let i = 0; i < 5; i++) {
      const email = `demo_se${i}_${tag}@circlesync.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: `SE${i}`, is_demo: true } });
      if (error) throw error;
      ids.push(data.user.id);
      await pg.query(`update profiles set city_id=$2, availability='{"weekday":["evening"],"weekend":["morning","afternoon"]}' where id=$1`, [data.user.id, city]);
      const c = createClient(URL_, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
      await c.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
      cl.push(c);
    }
    circle = (await pg.query(`insert into circles (name,city_id,status,started_at,video_unlocks_at,is_demo) values ('Season test',$1,'online_phase',effective_now()-interval '8 days',effective_now()+interval '22 days',true) returning id`, [city])).rows[0].id;
    for (const id of ids) await pg.query(`insert into circle_members (circle_id,user_id,status,accepted_at,joined_at,last_active_at) values ($1,$2,'active',effective_now(),effective_now()-interval '8 days',effective_now())`, [circle, id]);

    console.log('health');
    await pg.query(`update circle_members set last_active_at = effective_now() - interval '50 hours' where circle_id=$1 and user_id=$2`, [circle, ids[3]]);
    await pg.query(`update circle_members set last_active_at = effective_now() - interval '6 days' where circle_id=$1 and user_id=$2`, [circle, ids[4]]);
    await pg.query('select run_health_check($1)', [circle]);
    check('48h silence sends a private nudge', ((await cl[3].from('notifications').select('id').eq('type', 'nudge')).data ?? []).length === 1);
    check('5 days inside the window frees the seat', (await pg.query('select status from circle_members where circle_id=$1 and user_id=$2', [circle, ids[4]])).rows[0].status === 'removed');
    const h = (await pg.query('select score, signals from circle_health where circle_id=$1', [circle])).rows[0];
    check('health row written', !!h && h.signals.needs_backfill === true, JSON.stringify(h));

    console.log('video gate');
    const va = async () => (await cl[0].rpc('video_access', { p_circle: circle })).data as { audio: boolean; video: boolean };
    check('Day 9: no calls', !(await va()).audio && !(await va()).video);
    check('cannot vote for a season yet', !!(await cl[0].rpc('vote_season', { p_circle: circle, p_yes: true })).error);
    await pg.query(`update circles set started_at=effective_now()-interval '25 days', video_unlocks_at=effective_now()+interval '5 days' where id=$1`, [circle]);
    check('Day 26: audio only', (await va()).audio && !(await va()).video);
    await pg.query(`update circles set started_at=effective_now()-interval '30 days 1 hour', video_unlocks_at=effective_now()-interval '1 hour' where id=$1`, [circle]);
    check('Day 31: video open', (await va()).video);
    check('removed member gets no access', !!(await cl[4].rpc('video_access', { p_circle: circle })).error);

    console.log('season vote');
    for (let i = 0; i < 3; i++) await cl[i].rpc('vote_season', { p_circle: circle, p_yes: true });
    const season = async () => (await cl[0].rpc('get_season', { p_circle: circle })).data as Season;
    check('three yes votes is not enough', (await season()).status === 'voting');
    await cl[3].rpc('vote_season', { p_circle: circle, p_yes: true });
    const s1 = await season();
    check('fourth yes starts the season', s1.status === 'active');
    check('week 1 is proposed', s1.weeks.length === 1 && s1.weeks[0].status === 'voting', JSON.stringify(s1.weeks));
    check('café secret is not readable', !!(await cl[0].from('cafes').select('qr_secret')).error);
    check('café directory is readable', ((await cl[0].from('cafes').select('id,name').eq('city_id', city)).data ?? []).length > 0);

    console.log('season pass');
    const sid = (await pg.query('select id from seasons where circle_id=$1', [circle])).rows[0].id;
    const wk1 = (await season()).weeks[0].id;
    check('meetups are locked without a pass', !!(await cl[0].rpc('get_meetup', { p_id: wk1 })).error);
    check('clients cannot grant themselves a pass', !!(await cl[0].rpc('apply_entitlement', { p_user: ids[0], p_product: 'season_pass', p_season: sid, p_provider: 'x', p_ref: 'x', p_active: true })).error);
    check('SOS works without a pass', !(await cl[0].rpc('sos', { p_meetup: wk1 })).error);
    await pg.query('delete from reports where reporter = any($1)', [ids]);
    check('pricing is localised', ((await cl[0].rpc('pricing_for_me')).data as { currency: string }[]).every((p) => p.currency === 'USD'));
    for (let i = 0; i < 4; i++) await cl[i].rpc('mock_purchase', { p_product: 'season_pass', p_season: sid });
    check('pass unlocks the meetup', !(await cl[0].rpc('get_meetup', { p_id: wk1 })).error);
    check('entitlements report the pass', ((await cl[0].rpc('my_entitlements', { p_circle: circle })).data as { season_pass: boolean }).season_pass);

    console.log('eight weeks');
    let ok = { options: true, confirm: true, deck: true, checkin: true, reflect: true, done: true };
    for (let w = 1; w <= 8; w++) {
      await pg.query(`update seasons set starts_on = effective_now()::date + 3 - $2::int where circle_id=$1`, [circle, 7 * (w - 1)]);
      await pg.query('select season_tick($1)', [circle]);
      const id = (await season()).weeks.find((x) => x.week === w)?.id;
      if (!id) { ok = { ...ok, options: false }; break; }
      const get = async () => (await cl[0].rpc('get_meetup', { p_id: id })).data as Meetup;
      const first = await get();
      if (first.status === 'voting') {
        ok.options &&= first.options.length === 3 && first.options.every((o) => !!o.cafe_name);
        for (let i = 0; i < 4; i++) await cl[i].rpc('vote_meetup', { p_id: id, p_option: 'o2' });
      }
      const conf = await get();
      ok.confirm &&= conf.status === 'confirmed' || conf.status === 'completed';
      ok.deck &&= [1, 2, 3].every((l) => conf.deck?.cards.some((c) => c.intensity === l));
      await pg.query(`update meetups set status='confirmed', scheduled_at = effective_now() where id=$1`, [id]);
      const code = (await pg.query('select f.qr_secret from meetups m join cafes f on f.id=m.cafe_id where m.id=$1', [id])).rows[0].qr_secret;
      const wrong = await cl[0].rpc('check_in', { p_id: id, p_code: 'NOPE' });
      const right = await cl[0].rpc('check_in', { p_id: id, p_code: code.toLowerCase() });
      ok.checkin &&= !!wrong.error && !right.error && (await get()).checked_in;
      ok.reflect &&= !(await cl[0].rpc('submit_reflection', { p_id: id, p_mood: 4, p_safety: 5 })).error;
      await pg.query(`update meetups set scheduled_at = effective_now() - interval '4 hours' where id=$1`, [id]);
      await pg.query('select season_tick($1)', [circle]);
      ok.done &&= (await get()).status === 'completed';
    }
    check('every week offers 3 slots with cafés', ok.options);
    check('majority vote confirms each week', ok.confirm);
    check('every week has a deck with all three intensities', ok.deck);
    check('check-in rejects a wrong code and accepts the right one', ok.checkin);
    check('reflection saves every week', ok.reflect);
    check('each meetup completes', ok.done);
    check('season completes after week 8', (await season()).status === 'completed', (await season()).status);

    console.log('memory book and graduation');
    await pg.query('select generate_due_prompts($1)', [circle]);
    const pr = (await pg.query('select id from daily_prompts where circle_id=$1 order by day_number desc limit 1', [circle])).rows[0].id;
    const ans = await cl[0].rpc('submit_response', { p_prompt: pr, p_kind: 'text', p_body: 'Sunday breakfast with the windows open.' });
    await cl[1].rpc('submit_response', { p_prompt: pr, p_kind: 'text', p_body: 'The first cool evening of the year.' });
    await cl[1].rpc('send_appreciation', { p_response: (ans.data as { id: string }).id, p_note: 'Love this.' });
    type Book = { answers: unknown[]; items: unknown[]; meetups: unknown[] };
    const book = async (i: number) => (await cl[i].rpc('get_memory_book', { p_circle: circle })).data as Book;
    check('answers stay out without consent', (await book(1)).answers.length === 0, ans.error?.message);
    await cl[0].rpc('set_memory_consent', { p_circle: circle, p_include: true });
    check('appreciated answer appears after consent', (await book(1)).answers.length === 1);
    check('inside joke saves', !(await cl[2].rpc('add_memory_item', { p_circle: circle, p_kind: 'joke', p_body: 'The great chai incident' })).error);
    check('book lists all 8 meetups', (await book(0)).meetups.length === 8);
    check('outsider cannot read the book', !!(await cl[4].rpc('get_memory_book', { p_circle: circle })).error);
    for (let i = 0; i < 4; i++) await cl[i].rpc('vote_permanent', { p_circle: circle, p_yes: true });
    const grad = (await cl[0].rpc('get_graduation', { p_circle: circle })).data as { permanent: boolean; ritual: string[] };
    check('four yes votes make the circle permanent', grad.permanent);
    check('first ritual pack has 3 ideas', grad.ritual?.length === 3);

    console.log('circle plus');
    check('extra season needs Plus', !!(await cl[0].rpc('start_extra_season', { p_circle: circle })).error);
    await cl[0].rpc('mock_purchase', { p_product: 'plus_monthly' });
    check('Plus can suggest another season', !(await cl[0].rpc('start_extra_season', { p_circle: circle })).error);
    await pg.query(`delete from seasons where circle_id=$1 and status='voting'`, [circle]);

    console.log('geofence and SOS');
    const last = (await season()).weeks.find((x) => x.week === 8)!.id;
    const f = (await pg.query('select f.id, f.qr_secret, f.lat, f.lng from meetups m join cafes f on f.id=m.cafe_id where m.id=$1', [last])).rows[0];
    await pg.query('update cafes set lat=31.5, lng=74.3 where id=$1', [f.id]);
    await pg.query(`update meetups set scheduled_at = effective_now() where id=$1`, [last]);
    try {
      check('location required when the café has coordinates', !!(await cl[1].rpc('check_in', { p_id: last, p_code: f.qr_secret })).error);
      check('too far is rejected', !!(await cl[1].rpc('check_in', { p_id: last, p_code: f.qr_secret, p_lat: 31.6, p_lng: 74.3 })).error);
      check('nearby is accepted', !(await cl[1].rpc('check_in', { p_id: last, p_code: f.qr_secret, p_lat: 31.5005, p_lng: 74.3 })).error);
    } finally {
      await pg.query('update cafes set lat=$2, lng=$3 where id=$1', [f.id, f.lat, f.lng]);
    }
    await cl[0].from('trusted_contacts').insert({ user_id: ids[0], name: 'Mom', phone: '+12015550127' });
    const sos = await cl[0].rpc('sos', { p_meetup: last });
    check('SOS returns trusted contacts', !sos.error && (sos.data as unknown[]).length === 1, sos.error?.message);
    check('SOS reaches the staff queue', (await pg.query(`select 1 from reports where reporter=$1 and details='sos'`, [ids[0]])).rowCount === 1);
    await cl[2].rpc('submit_reflection', { p_id: last, p_mood: 2, p_safety: 1, p_note: 'uneasy' });
    check('low safety rating escalates', (await pg.query(`select 1 from reports where reporter=$1 and details like 'low_safety_pulse%'`, [ids[2]])).rowCount === 1);
  } finally {
    if (ids.length) await pg.query('delete from reports where reporter = any($1) or target_user = any($1)', [ids]);
    if (ids.length) await pg.query('delete from season_passes where user_id = any($1)', [ids]);
    if (circle) await pg.query('delete from circles where id=$1', [circle]);
    for (const id of ids) await admin.auth.admin.deleteUser(id);
    await pg.end();
  }
  console.log(`\n${total - fails}/${total} checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
