/* Read-only backup of the cloud project: every public table, auth accounts and storage files, into backups/<time>/.
   The output holds personal data and password hashes: it is gitignored and must stay on this machine. */
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { connect } from './_db';
config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });

async function main() {
  const dir = path.resolve(__dirname, '../backups', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(path.join(dir, 'tables'), { recursive: true });
  const { client: pg } = await connect();
  const tables = (await pg.query(`select schemaname s, tablename t from pg_tables where schemaname='public' union all select 'auth', unnest(array['users','identities']) order by 1,2`)).rows;
  const counts: Record<string, number> = {};
  await pg.query('begin isolation level repeatable read read only');
  for (const { s, t } of tables) {
    const rows = (await pg.query(`select coalesce(json_agg(x), '[]'::json)::text j, count(*)::int n from "${s}"."${t}" x`)).rows[0];
    fs.writeFileSync(path.join(dir, 'tables', `${s}.${t}.json`), rows.j);
    counts[`${s}.${t}`] = rows.n;
  }
  const objects = (await pg.query('select bucket_id b, name from storage.objects')).rows;
  await pg.query('commit');
  await pg.end();
  const admin = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  for (const o of objects) {
    const { data, error } = await admin.storage.from(o.b).download(o.name);
    if (error) throw new Error(`storage ${o.b}: ${error.message}`);
    const file = path.join(dir, 'storage', o.b, ...String(o.name).split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await data.arrayBuffer()));
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), counts, files: objects.length }, null, 2));
  console.log(`backup: ${tables.length} tables, ${Object.values(counts).reduce((a, b) => a + b, 0)} rows, ${objects.length} files -> ${path.relative(process.cwd(), dir)}`);
}
main().catch((e) => { console.error('BACKUP FAILED', e.message ?? e); process.exit(1); });
