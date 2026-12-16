/* End-to-end check of the Phase 2 backend path with a throwaway demo user: age gate → consent → selfie → verification
   → onboarding → pool. Run: npm run test:flow */
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });
const { mockEmbed } = require('../src/lib/embedding') as typeof import('../src/lib/embedding');

let fails = 0;
const check = (n: string, ok: boolean, x = '') => { console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : x); if (!ok) fails++; };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

(async () => {
  const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, opts);
  const email = `demo_flow_${Date.now().toString(36)}@circlesync.test`;
  const { data: created, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: 'Flow', is_demo: true } });
  if (error) throw error;
  const uid = created.user.id;
  const c = createClient(URL_, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
  await c.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
  const { client: pg } = await connect();
  try {
    const p0 = await c.from('profiles').select('*').eq('id', uid).single();
    check('profile row auto-created by trigger', p0.data?.first_name === 'Flow' && p0.data?.is_demo === true);
    check('verification status starts as none', (await c.rpc('get_verification_status')).data === 'none');
    const under = await c.rpc('set_date_of_birth', { p_dob: new Date(Date.now() - 17 * 365 * 864e5).toISOString().slice(0, 10) });
    check('under-18 DOB rejected', !!under.error);
    check('adult DOB accepted', !(await c.rpc('set_date_of_birth', { p_dob: '1995-06-15' })).error);
    const early = await c.rpc('submit_onboarding', { p_payload: {} as never });
    check('onboarding blocked before consent', !!early.error);
    check('consent recorded', !(await c.rpc('record_consent', { p_terms_version: '2026-01' })).error);

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
    const bad = await c.storage.from('selfies').upload(`${created.user.id.replace(/.$/, '0')}/x.jpg`, jpg, { contentType: 'image/jpeg' });
    check("cannot upload into someone else's selfie folder", !!bad.error);
    const up = await c.storage.from('selfies').upload(`${uid}/self.jpg`, jpg, { contentType: 'image/jpeg' });
    check('can upload own selfie', !up.error, up.error?.message);
    const rd = await c.storage.from('selfies').download(`${uid}/self.jpg`);
    check('selfie is not readable by its owner or others (staff only)', !!rd.error);
    const ver = await c.rpc('submit_verification', { p_selfie_path: `${uid}/self.jpg` });
    check('verification submitted (dev auto-approve ⇒ approved)', ver.data === 'approved' || ver.data === 'pending', String(ver.error?.message));
    const spoof = await c.rpc('submit_verification', { p_selfie_path: `someone-else/self.jpg` });
    check('verification rejects foreign paths', !!spoof.error);

    const city = (await pg.query(`select id from cities where name='New York'`)).rows[0].id;
    check('draft autosave works', !(await c.rpc('save_onboarding_draft', { p_step: 2, p_data: { firstName: 'Flow' } as never })).error);
    const payload = {
      first_name: 'Flow', city_id: city, languages: ['en', 'ur'], gender: 'woman', circle_pref: 'women_only', age_pref_range: 8, avatar_key: 'a3',
      interests: ['coffee', 'books', 'travel', 'music', 'art'], goals: ['friends'], personality: { traits: { O: 0.7 } }, values: { family: 4 },
      availability: { weekday: ['evening'] }, budget_band: 'mid', notify_time: '19:00', timezone: 'America/New_York',
    };
    const badType = await c.rpc('submit_onboarding', { p_payload: { ...payload, gender: 'man' } as never });
    check('women-only with a man is rejected', !!badType.error);
    const few = await c.rpc('submit_onboarding', { p_payload: { ...payload, interests: ['coffee'] } as never });
    check('fewer than 5 interests rejected', !!few.error);
    const ok = await c.rpc('submit_onboarding', { p_payload: payload as never, p_embedding: mockEmbed('coffee books travel music art') });
    check('onboarding submitted with embedding', !ok.error, ok.error?.message);
    const pool = (await c.rpc('get_pool_status')).data as { in_pool: boolean; city_name: string; position: number } | null;
    check('user is in the pool for their city', pool?.in_pool === true && pool?.city_name === 'New York' && (pool?.position ?? 0) >= 1, JSON.stringify(pool));
    const p1 = await c.from('profiles').select('onboarding_done,verified,interest_embedding').eq('id', uid).single();
    check('profile marked done + embedded', p1.data?.onboarding_done === true && !!p1.data?.interest_embedding);
  } finally {
    await pg.query('delete from verifications where user_id=$1', [uid]);
    await admin.storage.from('selfies').remove([`${uid}/self.jpg`]);
    await admin.auth.admin.deleteUser(uid);
    await pg.end();
  }
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
