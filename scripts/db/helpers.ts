import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import type { LocalDb } from './local';

export type Person = { id: string; db: Client; rpc: <T = unknown>(fn: string, ...args: unknown[]) => Promise<T>; rows: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<T[]> };

/** Creates an account and returns a connection that acts exactly like that signed-in user through the API. */
export async function person(local: LocalDb, meta: Record<string, unknown> = { accepted_terms: '2026-12' }, email?: string): Promise<Person> {
  const id = randomUUID();
  await local.admin.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, email ?? `${id}@test.local`, meta]);
  const db = await local.connect();
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.query('set role authenticated');
  const rows = async <T>(sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows as T[];
  const rpc = async <T>(fn: string, ...args: unknown[]) => {
    const marks = args.map((_, i) => `$${i + 1}`).join(', ');
    const r = await db.query(`select public.${fn}(${marks}) as out`, args);
    return r.rows[0].out as T;
  };
  return { id, db, rpc, rows };
}

/** What the client would see: the error code and the field it belongs to. */
export async function failure(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as { message: string; detail?: string };
    return err.detail ? `${err.message}:${err.detail}` : err.message;
  }
  return 'ok';
}

export const basics = (over: Record<string, unknown> = {}) => ({
  first_name: 'Emily', last_name: 'Carter', username: `u${randomUUID().slice(0, 8)}`, date_of_birth: '1998-04-02', gender: 'woman', ...over,
});

export async function upload(p: Person, bucket: 'photos' | 'selfies', name = `${p.id}/${randomUUID()}.jpg`): Promise<string> {
  await p.db.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name]);
  return name;
}

export async function addPhoto(p: Person): Promise<string> {
  return p.rpc<string>('add_photo', await upload(p, 'photos'), await upload(p, 'photos'));
}

export async function onboard(local: LocalDb, p: Person): Promise<void> {
  const city = (await local.admin.query("select id, country_code from cities where name = 'Austin'")).rows[0];
  const interests = (await local.admin.query('select id from interests order by slug limit 3')).rows.map((r) => r.id as string);
  await p.rpc('save_basics', basics());
  await addPhoto(p);
  await addPhoto(p);
  await p.rpc('finish_photos');
  await p.rpc('save_location', { country_code: city.country_code, city_id: city.id, latitude: 30.267153, longitude: -97.743061, max_distance_km: 40, address: '500 Congress Ave' });
  await p.rpc('save_interests', interests, []);
  await p.rpc('save_lifestyle', { languages: [{ code: 'en', proficiency: 'native' }] });
  await p.rpc('complete_onboarding');
}
