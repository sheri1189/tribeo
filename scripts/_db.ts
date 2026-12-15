import { config } from 'dotenv';
import { Client } from 'pg';
import path from 'node:path';

config({ path: path.resolve(__dirname, '../.env.local'), quiet: true });
config({ path: path.resolve(__dirname, '../.env.secrets'), quiet: true });

export function projectRef(): string {
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!ref) throw new Error('SUPABASE_PROJECT_REF missing in .env.local');
  return ref;
}

/** Candidate connection strings, tried in order. Password is URL-encoded, never printed. */
export function dbCandidates(): { label: string; conn: string }[] {
  const pw = encodeURIComponent(process.env.SUPABASE_DB_PASSWORD ?? '');
  const ref = projectRef();
  const out = [{ label: 'direct', conn: `postgresql://postgres:${pw}@db.${ref}.supabase.co:5432/postgres` }];
  const regions = [
    'ap-south-1', 'ap-southeast-1', 'ap-southeast-2', 'ap-northeast-1', 'ap-northeast-2', 'eu-central-1',
    'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-north-1', 'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
    'ca-central-1', 'sa-east-1', 'me-central-1',
  ];
  for (const r of regions) {
    for (const n of [0, 1]) {
      out.push({
        label: `pooler-${r}-aws-${n}`,
        conn: `postgresql://postgres.${ref}:${pw}@aws-${n}-${r}.pooler.supabase.com:5432/postgres`,
      });
    }
  }
  return out;
}

export async function connect(): Promise<{ client: Client; label: string }> {
  const override = process.env.DATABASE_URL;
  const list = override ? [{ label: 'DATABASE_URL', conn: override }] : dbCandidates();
  let lastErr = '';
  for (const c of list) {
    const client = new Client({ connectionString: c.conn, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 6000 });
    try {
      await client.connect();
      return { client, label: c.label };
    } catch (e) {
      lastErr = (e as Error).message.replace(/postgresql:\/\/[^\s]+/g, '<conn>');
      await client.end().catch(() => undefined);
    }
  }
  throw new Error(`Could not connect to Supabase Postgres. Last error: ${lastErr}`);
}
