/* Generates src/types/database.ts from the cloud DB using the Supabase CLI over a direct DB connection. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { projectRef } from './_db';

const pw = encodeURIComponent(process.env.SUPABASE_DB_PASSWORD ?? '');
const url = `postgresql://postgres:${pw}@db.${projectRef()}.supabase.co:5432/postgres`;
const r = spawnSync('npx', ['supabase', 'gen', 'types', 'typescript', '--db-url', url, '--schema', 'public'], { encoding: 'utf8', shell: true });
if (r.status !== 0 || !r.stdout.includes('export type Database')) {
  console.error('type generation failed:', (r.stderr || '').replace(/postgresql:\/\/\S+/g, '<conn>').slice(0, 400));
  process.exit(1);
}
fs.writeFileSync(path.resolve(__dirname, '../src/types/database.ts'), r.stdout);
console.log('wrote src/types/database.ts');
