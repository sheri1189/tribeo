/* Removes ALL demo data (is_demo circles/profiles, demo auth users). Safe to re-run. */
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });

async function main() {
  const admin = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { client: pg } = await connect();
  await pg.query('delete from circles where is_demo');
  const users = (await pg.query(`select u.id from auth.users u left join profiles p on p.id = u.id where p.is_demo or u.email like 'demo\\_%@circlesync.test' escape '\\'`)).rows;
  for (const u of users) await admin.auth.admin.deleteUser(u.id);
  console.log(`removed ${users.length} demo users and all demo circles`);
  await pg.end();
}
main().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
