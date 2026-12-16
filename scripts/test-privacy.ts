/** Live checks: rate limit, data export and full erasure. Creates and removes its own demo_ user. npm run test:privacy */
import { createClient } from '@supabase/supabase-js';
import { connect } from './_db';

let failed = 0;
const check = (name: string, ok: boolean, info = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name} ${ok ? '' : info}`);
};

async function main() {
  const { client: pg } = await connect();
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, opts);
  const me = createClient(url, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
  const email = `demo_pv_${Date.now().toString(36)}@circlesync.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'Flow-Test-1!', email_confirm: true, user_metadata: { first_name: 'PV', is_demo: true } });
  if (error) throw error;
  const uid = data.user.id;
  let circle = '';
  let reportId = '';
  let passId = '';
  try {
    await me.auth.signInWithPassword({ email, password: 'Flow-Test-1!' });
    circle = (await pg.query(`insert into circles (name,status,started_at,is_demo) values ('Privacy test','online_phase',effective_now(),true) returning id`)).rows[0].id;
    await pg.query(`insert into circle_members (circle_id,user_id,status,accepted_at,joined_at) values ($1,$2,'active',effective_now(),effective_now())`, [circle, uid]);

    // Things a modified client must not be able to do.
    for (const [fn, args] of [
      ['notify_user', { p_user: uid, p_type: 'x', p_category: 'circle', p_title: 'x', p_body: 'x' }],
      ['system_message', { p_circle: circle, p_body: 'x' }],
      ['dissolve_circle', { p_circle: circle }],
      ['activate_circle', { p_circle: circle }],
      ['run_maintenance', {}],
      ['apply_entitlement', {}],
    ] as const) {
      const r = await me.rpc(fn, args);
      check(`cannot call ${fn}`, !!r.error && /permission denied|Could not find/i.test(r.error.message), r.error?.message ?? 'call succeeded');
    }
    await me.from('profiles').update({ date_of_birth: '2015-01-01', gender: 'woman' }).eq('id', uid);
    const prof = (await pg.query('select date_of_birth, gender from profiles where id=$1', [uid])).rows[0];
    check('cannot rewrite age or gender directly', prof.date_of_birth === null && prof.gender === null, JSON.stringify(prof));

    let limited = '';
    for (let i = 0; i < 32 && !limited; i++) {
      const r = await me.rpc('post_message', { p_circle: circle, p_body: `hello ${i}`, p_kind: 'text' });
      if (r.error) limited = r.error.message;
    }
    check('chat is rate limited', limited === 'rate_limited', limited);

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const files = [['selfies', `${uid}/a.jpg`], ['photos', `${uid}/a.jpg`], ['responses', `${circle}/${uid}/a.jpg`]] as const;
    for (const [bucket, path] of files) {
      const up = await me.storage.from(bucket).upload(path, jpg, { contentType: 'image/jpeg' });
      check(`upload to ${bucket}`, !up.error, up.error?.message);
    }
    const mine = ((await me.rpc('my_files')).data ?? []) as { bucket: string; path: string }[];
    check('my_files lists all uploads', mine.length === 3, String(mine.length));
    const exported = (await me.rpc('export_my_data')).data as { files?: unknown[]; memory_items?: unknown[] } | null;
    check('export includes files and memory items', exported?.files?.length === 3 && Array.isArray(exported.memory_items));

    check('owner cannot read the selfie in normal use', !!(await me.storage.from('selfies').download(files[0][1])).error);
    check('erasure starts', !(await me.rpc('begin_erasure')).error);
    for (const [bucket, path] of files) await me.storage.from(bucket).remove([path]);
    const left = (await pg.query(`select count(*)::int n from storage.objects where name like '%' || $1 || '%'`, [uid])).rows[0].n;
    check('owner can remove every file', left === 0, `${left} left`);
    // Retention: a long-closed Circle's media is listed for purging, a fresh one is not.
    const old = `${circle}/${uid}/old.jpg`;
    await me.storage.from('responses').upload(old, jpg, { contentType: 'image/jpeg' });
    const listed = async () => (await pg.query('select 1 from expired_media() where path=$1', [old])).rowCount;
    await pg.query(`update circles set status='closed' where id=$1`, [circle]);
    check('recently closed media is kept', (await listed()) === 0);
    await pg.query(`update circles set closed_at=now() - interval '91 days' where id=$1`, [circle]);
    check('media past retention is listed', (await listed()) === 1);
    check('members cannot call expired_media', !!(await me.rpc('expired_media')).error);
    await me.storage.from('responses').remove([old]);

    // Rows in the tables that once blocked deletion.
    reportId = (await pg.query(`insert into reports (reporter, target_user, target_type, reason) values ($1,$1,'member','other') returning id`, [uid])).rows[0].id;
    await pg.query(`insert into appreciation_notes (from_user, to_user, note) values ($1,$1,'x')`, [uid]);
    await pg.query(`insert into feedback (user_id, circle_id, moment) values ($1,$2,'test')`, [uid, circle]);
    passId = (await pg.query(`insert into season_passes (user_id) values ($1) returning id`, [uid])).rows[0].id;
    const del = await me.rpc('delete_account');
    check('account deletes', !del.error, del.error?.message);
    check('profile is gone', (await pg.query('select 1 from profiles where id=$1', [uid])).rowCount === 0);
  } finally {
    // Delete only the rows this run created, by id: these two tables outlive the account.
    if (reportId) await pg.query('delete from reports where id=$1', [reportId]);
    if (passId) await pg.query('delete from season_passes where id=$1', [passId]);
    await admin.auth.admin.deleteUser(uid).catch(() => {});
    if (circle) {
      await pg.query('delete from circle_messages where circle_id=$1', [circle]);
      await pg.query('delete from circles where id=$1', [circle]);
    }
    await pg.end();
  }
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
}

void main();
