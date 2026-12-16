/* Seeds demo data: 40 users (demo_*@circlesync.test, password below), 6 circles (≈10 days old), answers, notes, messages.
   Everything is flagged is_demo and removable with `npm run demo:remove`. Uses the secret key (local only). */
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });

export const DEMO_PASSWORD = 'Demo-Pass-123!';
const firstNames = ['Emily', 'Michael', 'Jessica', 'David', 'Ashley', 'Christopher', 'Sarah', 'Matthew', 'Lauren', 'Joshua', 'Megan', 'Andrew', 'Olivia', 'Daniel', 'Hannah', 'James', 'Rachel', 'Ryan', 'Samantha', 'Tyler',
  'Abigail', 'Nicholas', 'Madison', 'Brandon', 'Chloe', 'Jacob', 'Natalie', 'Ethan', 'Grace', 'Nathan', 'Victoria', 'Dylan', 'Sophia', 'Caleb', 'Kayla', 'Logan', 'Brooke', 'Mason', 'Allison', 'Connor'];
const woman = new Set(['Emily', 'Jessica', 'Ashley', 'Sarah', 'Lauren', 'Megan', 'Olivia', 'Hannah', 'Rachel', 'Samantha', 'Abigail', 'Madison', 'Chloe', 'Natalie', 'Grace', 'Victoria', 'Sophia', 'Kayla', 'Brooke', 'Allison']);
const interests = ['coffee', 'books', 'basketball', 'travel', 'music', 'cooking', 'photography', 'hiking', 'movies', 'art', 'tech', 'fitness'];
const answers = [
  'Honestly, a quiet coffee on the porch while the city winds down.', 'My grandma\'s mac and cheese. Nothing else comes close.', 'Rainy afternoons with a book and zero plans.',
  'I finally called an old friend after two years and it felt like no time had passed.', 'A long drive with the windows down and old songs playing.', 'Learning to say no without apologising was my big win this year.',
  'Sunrise in the Rockies, nobody around, just silence and coffee.', 'I laughed until I cried at my own joke last night.', 'Slow mornings, good coffee, then a walk with no destination.',
];

async function main() {
  const admin = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { client: pg } = await connect();
  const existing = await pg.query(`select count(*)::int n from profiles where is_demo`);
  if (existing.rows[0].n > 0) { console.log('demo data already present — run `npm run demo:remove` first'); await pg.end(); return; }
  const cities = (await pg.query(`select id, name from cities where name in ('New York','Los Angeles','Chicago') and country = 'US' order by name`)).rows;
  const ids: string[] = [];
  for (let i = 0; i < firstNames.length; i++) {
    const { data, error } = await admin.auth.admin.createUser({ email: `demo_${i + 1}@circlesync.test`, password: DEMO_PASSWORD, email_confirm: true, user_metadata: { first_name: firstNames[i], is_demo: true } });
    if (error) throw error;
    ids.push(data.user.id);
    const w = woman.has(firstNames[i]);
    await pg.query(`update profiles set first_name=$2, gender=$3, date_of_birth=$4, city_id=$5, avatar_key=$6, interests=$7, verified=true, verified_at=now(), onboarding_done=true, onboarding_step=99, consented_at=now(), terms_version='1.0', timezone=(select timezone from cities where id=$5), is_demo=true where id=$1`,
      [data.user.id, firstNames[i], w ? 'woman' : 'man', `${1990 + (i % 12)}-0${1 + (i % 9)}-1${i % 9}`, cities[i % 3].id, `avatar_${(i % 12) + 1}`, [interests[i % 12], interests[(i + 3) % 12], interests[(i + 7) % 12]]]);
  }
  // 6 circles of 5–6 members, ~10 days in
  const groups = [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15, 16], [17, 18, 19, 20, 21], [22, 23, 24, 25, 26, 27], [28, 29, 30, 31, 32]];
  for (const [gi, g] of groups.entries()) {
    const c = (await pg.query(`insert into circles (name, city_id, status, started_at, video_unlocks_at, is_demo) values ($1,$2,'online_phase', effective_now() - interval '10 days' + interval '1 hour', effective_now() + interval '20 days' + interval '1 hour', true) returning id`,
      [`Demo Circle ${gi + 1}`, cities[gi % 3].id])).rows[0].id;
    for (const m of g) await pg.query(`insert into circle_members (circle_id, user_id, status, accepted_at, joined_at, shared_interests, why_fit) values ($1,$2,'active', effective_now() - interval '10 days', effective_now() - interval '10 days', $3, 'You both light up when talking about the small things.')`, [c, ids[m], [interests[gi], interests[gi + 3]]]);
    await pg.query('select generate_due_prompts($1)', [c]);
    const prompts = (await pg.query(`select id, day_number, drops_at from daily_prompts where circle_id=$1 and drops_at <= effective_now() order by day_number`, [c])).rows;
    for (const p of prompts) for (const [k, m] of g.entries()) {
      if ((p.day_number + k) % 7 === 0) continue; // a few misses for realism
      await pg.query(`insert into responses (prompt_id, circle_id, user_id, kind, body, moderation, created_at, is_late) values ($1,$2,$3,'text',$4,'approved',$5,false)`,
        [p.id, c, ids[m], answers[(p.day_number * 3 + k) % answers.length], new Date(new Date(p.drops_at).getTime() + (k + 1) * 3600_000)]);
    }
    for (const [k, m] of g.entries()) if (k > 0) await pg.query(`insert into appreciation_notes (response_id, from_user, to_user, note, created_at) select r.id, $2, $3, $4, effective_now() - interval '2 days' from responses r where r.circle_id=$1 and r.user_id=$3 order by r.created_at limit 1 on conflict do nothing`, [c, ids[g[k - 1]], ids[m], 'Your answer about slow mornings made my whole day gentler.']);
    await pg.query(`insert into circle_messages (circle_id, user_id, kind, body, moderation) values ($1,$2,'text','Good morning everyone, what are we all up to today?','approved'), ($1,$3,'text','Coffee first, everything else after.','approved')`, [c, ids[g[0]], ids[g[1]]]);
  }
  // pool members who are not in a circle yet (for the matching sim / admin screen)
  for (const i of [33, 34, 35, 36, 37, 38, 39]) await pg.query(`insert into match_pool (user_id, city_id, priority) select $1, city_id, 0 from profiles where id=$1 on conflict do nothing`, [ids[i]]).catch(() => undefined);
  console.log(`seeded ${ids.length} demo users (demo_1..demo_${ids.length}@circlesync.test / ${DEMO_PASSWORD}), ${groups.length} circles`);
  await pg.end();
}
main().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
