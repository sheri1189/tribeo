/**
 * Development-only demo people for the LOCAL database. Every account has a `demo_` email so it can be
 * removed in one statement. Each one is created through the same functions the app calls, so server
 * validation applies to them too.
 */
import type { LocalDb } from './local';
import { addPhoto, person, type Person } from './helpers';

const PEOPLE = [
  { first: 'Emily', last: 'Carter', gender: 'woman', born: '1998-04-02', city: 'Austin', languages: ['en'] },
  { first: 'Jake', last: 'Thompson', gender: 'man', born: '1995-11-20', city: 'Austin', languages: ['en'] },
  { first: 'Sofia', last: 'Ramirez', gender: 'woman', born: '2000-07-15', city: 'Austin', languages: ['en'] },
  { first: 'Marcus', last: 'Lee', gender: 'man', born: '1992-01-30', city: 'Seattle', languages: ['en'] },
  { first: 'Olivia', last: 'Brooks', gender: 'woman', born: '1996-09-09', city: 'Seattle', languages: ['en'] },
  { first: 'Daniel', last: 'Reed', gender: 'man', born: '1990-03-18', city: 'New York', languages: ['en'] },
  { first: 'Ava', last: 'Nguyen', gender: 'woman', born: '1997-05-21', city: 'Chicago', languages: ['en'] },
  { first: 'Noah', last: 'Bennett', gender: 'man', born: '1993-08-12', city: 'Denver', languages: ['en'] },
  { first: 'Maya', last: 'Patel', gender: 'woman', born: '1999-02-27', city: 'San Diego', languages: ['en'] },
];

export async function seedDemo(local: LocalDb): Promise<string[]> {
  const interests = (await local.admin.query<{ id: string }>('select id from interests order by slug limit 12')).rows.map((r) => r.id);
  const ids: string[] = [];
  const people: Person[] = [];
  for (const [i, d] of PEOPLE.entries()) {
    const username = `demo_${d.first.toLowerCase()}`;
    const found = await local.admin.query<{ country_code: string; id: string; latitude: string; longitude: string }>(
      'select country_code, id, latitude, longitude from cities where name = $1 limit 1', [d.city]);
    const city = found.rows[0];
    if (!city) throw new Error(`demo seed: unknown city ${d.city}`);
    const p = await person(local, undefined, `${username}@example.com`);
    await p.rpc('save_basics', { first_name: d.first, last_name: d.last, username, date_of_birth: d.born, gender: d.gender });
    await addPhoto(p);
    await addPhoto(p);
    await p.rpc('finish_photos');
    await p.rpc('save_location', { country_code: city.country_code, city_id: city.id, latitude: Number(city.latitude), longitude: Number(city.longitude), max_distance_km: 25 });
    await p.rpc('save_interests', interests.slice(i, i + 5), []);
    await p.rpc('save_lifestyle', { languages: d.languages.map((code) => ({ code, proficiency: 'fluent' })) });
    await p.rpc('complete_onboarding');
    ids.push(p.id);
    people.push(p);
  }
  const coffee = (await local.admin.query<{ id: string }>("select id from categories where kind = 'table_talk' and slug = 'coffee' limit 1")).rows[0];
  if (coffee && people[0] && people[1] && people[2]) {
    const start = new Date(Date.now() + 15 * 60_000).toISOString();
    const end = new Date(Date.now() + 90 * 60_000).toISOString();
    const talkId = await people[0].rpc<string>('broadcast_table_talk', {
      category_id: coffee.id,
      venue_name: 'Blue Door Coffee',
      latitude: 30.267,
      longitude: -97.743,
      starts_at: start,
      ends_at: end,
      expires_at: end,
      message: "I'll be at the corner table — come say hi!",
      audiences: [{ kind: 'nearby', radius_km: 16 }],
      capacity: 4,
      approval_required: false,
    });
    await local.admin.query('select private.process_table_talk_broadcasts(10, 100)');
    await people[1].rpc('table_talk_action', talkId, 'join');
    await people[2].rpc('table_talk_action', talkId, 'interest');
  }
  return ids;
}

export async function removeDemo(local: LocalDb): Promise<number> {
  const r = await local.admin.query("delete from auth.users where email like 'demo\\_%'");
  return r.rowCount ?? 0;
}
