/* Applies supabase/migrations/*.sql (and optionally supabase/seed.sql) to the cloud DB via direct Postgres.
   Records each file in supabase_migrations.schema_migrations. Also writes supabase/manual/all_migrations.sql
   so the same SQL can be pasted into the dashboard SQL editor if no connection is possible. Never prints secrets. */
import fs from 'node:fs';
import path from 'node:path';
import { connect } from './_db';

const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'supabase/migrations');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const withSeed = process.argv.includes('--seed');
const manualOnly = process.argv.includes('--manual-only');

function writeManual() {
  const parts = files.map((f) => `-- ===== ${f} =====\n${fs.readFileSync(path.join(dir, f), 'utf8')}`);
  const seed = path.join(root, 'supabase/seed.sql');
  if (fs.existsSync(seed)) parts.push(`-- ===== seed.sql =====\n${fs.readFileSync(seed, 'utf8')}`);
  fs.mkdirSync(path.join(root, 'supabase/manual'), { recursive: true });
  fs.writeFileSync(path.join(root, 'supabase/manual/all_migrations.sql'), parts.join('\n\n'));
  console.log('wrote supabase/manual/all_migrations.sql');
}

async function main() {
  writeManual();
  if (manualOnly) return;
  const { client, label } = await connect();
  console.log('connected via', label);
  await client.query('create schema if not exists supabase_migrations');
  await client.query(`create table if not exists supabase_migrations.schema_migrations (version text primary key, name text, statements text[])`);
  const done = new Set((await client.query('select version from supabase_migrations.schema_migrations')).rows.map((r) => r.version));
  for (const f of files) {
    const version = f.split('_')[0];
    if (done.has(version)) { console.log('skip', f); continue; }
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into supabase_migrations.schema_migrations (version, name) values ($1,$2)', [version, f.replace(/^\d+_|\.sql$/g, '')]);
      await client.query('commit');
      console.log('applied', f);
    } catch (e) {
      await client.query('rollback').catch(() => undefined);
      const err = e as Error & { position?: string };
      console.error('FAILED', f, '-', err.message, err.position ? `(pos ${err.position})` : '');
      process.exitCode = 1;
      await client.end();
      return;
    }
  }
  if (withSeed && fs.existsSync(path.join(root, 'supabase/seed.sql'))) {
    await client.query(fs.readFileSync(path.join(root, 'supabase/seed.sql'), 'utf8'));
    console.log('seed applied');
  }
  await client.end();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
