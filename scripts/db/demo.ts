/**
 * Development-only demo people for the LOCAL database. Every account has a `demo_` email so it can be
 * removed in one statement. Each one is created through the same functions the app calls, so server
 * validation applies to them too.
 */
import type { LocalDb } from './local';
import { addPhoto, person } from './helpers';

const PEOPLE = [
  { first: 'Ayesha', last: 'Khan', gender: 'woman', born: '1998-04-02', city: 'Lahore', languages: ['ur', 'en'] },
  { first: 'Bilal', last: 'Ahmed', gender: 'man', born: '1995-11-20', city: 'Lahore', languages: ['ur'] },
  { first: 'Hira', last: 'Malik', gender: 'woman', born: '2000-07-15', city: 'Lahore', languages: ['en'] },
  { first: 'Usman', last: 'Raza', gender: 'man', born: '1992-01-30', city: 'Karachi', languages: ['ur', 'en'] },
  { first: 'Sana', last: 'Iqbal', gender: 'woman', born: '1996-09-09', city: 'Karachi', languages: ['ur'] },
  { first: 'Daniel', last: 'Reed', gender: 'man', born: '1990-03-18', city: 'New York', languages: ['en'] },
];

export async function seedDemo(local: LocalDb): Promise<string[]> {
  const interests = (await local.admin.query<{ id: string }>('select id from interests order by slug limit 12')).rows.map((r) => r.id);
  const ids: string[] = [];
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
  }
  return ids;
}

export async function removeDemo(local: LocalDb): Promise<number> {
  const r = await local.admin.query("delete from auth.users where email like 'demo\\_%'");
  return r.rowCount ?? 0;
}
