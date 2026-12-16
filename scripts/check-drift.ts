/* Compares every function in the live database with the latest definition in supabase/migrations, so a stale or
   hand-edited function is noticed. Run: npm run db:drift */
import fs from 'node:fs';
import path from 'node:path';
import { connect } from './_db';

(async () => {
  const dir = path.resolve(__dirname, '../supabase/migrations');
  const latest = new Map<string, { file: string; body: string }>();
  for (const f of fs.readdirSync(dir).sort()) {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of sql.matchAll(/create or replace function\s+(?:public\.)?(\w+)\s*\([\s\S]*?\bas \$(\w*)\$([\s\S]*?)\$\2\$/gi)) latest.set(m[1], { file: f, body: m[3] });
  }
  const { client } = await connect();
  const rows = (await client.query("select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace")).rows as { proname: string; prosrc: string }[];
  await client.end();
  const norm = (x: string) => x.replace(/\r/g, '').trim();
  let drift = 0;
  for (const [name, v] of latest) {
    if (rows.some((r) => r.proname === name && norm(r.prosrc) === norm(v.body))) continue;
    drift++;
    console.log('DRIFT', name, '- expected definition from', v.file);
  }
  console.log(drift ? `${drift} function(s) differ` : `ok: ${latest.size} functions match`);
  process.exit(drift ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
