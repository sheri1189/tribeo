/**
 * A throwaway local PostgreSQL 17 with the schema applied from scratch. This is the "database reset":
 * it only ever touches a temporary directory on this machine, never a Supabase project.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });

export type LocalDb = {
  admin: Client;
  connect: () => Promise<Client>;
  stop: () => Promise<void>;
  migrations: string[];
};

export async function startLocalDb(): Promise<LocalDb> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tribeo-db-'));
  if (typeof process.getuid === 'function' && process.getuid() === 0) fs.chmodSync(dir, 0o755);
  const port = await freePort();
  const pg = new EmbeddedPostgres({
    databaseDir: path.join(dir, 'data'), user: 'postgres', password: 'local-only', port, persistent: true, // we delete the directory ourselves, with retries
    initdbFlags: ['--encoding=UTF8'], onLog: () => undefined, onError: () => undefined,
    createPostgresUser: typeof process.getuid === 'function' && process.getuid() === 0,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('tribeo');
  const clients: Client[] = [];
  const connect = async () => {
    const c = new Client({ host: 'localhost', port, user: 'postgres', password: 'local-only', database: 'tribeo' });
    await c.connect();
    clients.push(c);
    return c;
  };
  const stop = async () => {
    await Promise.all(clients.map((c) => c.end().catch(() => undefined)));
    await pg.stop();
    // Windows releases the data directory a moment after postgres exits.
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    } catch {
      console.warn(`could not remove temporary database directory ${dir}`);
    }
  };
  try {
    const setup = await connect();
    await setup.query('alter database tribeo set search_path = "$user", public, extensions');
    await setup.query(read('scripts/db/supabase-stubs.sql'));
    const admin = await connect(); // picks up the search_path
    const migrations = fs.readdirSync(path.join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
    for (const f of migrations) {
      try {
        await admin.query(read(`supabase/migrations/${f}`));
      } catch (e) {
        throw new Error(`${f}: ${(e as Error).message}`);
      }
    }
    await admin.query(read('supabase/seed.sql'));
    return { admin, connect, stop, migrations };
  } catch (e) {
    await stop();
    throw e;
  }
}

if (process.argv[1]?.endsWith('local.ts')) {
  void (async () => {
    const db = await startLocalDb();
    const count = async (sql: string) => (await db.admin.query<{ n: number }>(sql)).rows[0]!.n;
    console.log(`migrations applied: ${db.migrations.length}`);
    console.log(`public tables: ${await count("select count(*)::int n from pg_tables where schemaname = 'public'")}`);
    console.log(`without RLS: ${await count("select count(*)::int n from pg_tables where schemaname = 'public' and not rowsecurity")}`);
    console.log(`interests: ${await count('select count(*)::int n from interests')}, cities: ${await count('select count(*)::int n from cities')}`);
    await db.stop();
  })().catch((e: Error) => {
    console.error(e.message);
    process.exit(1);
  });
}
