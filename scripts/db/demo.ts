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
  const austin = (await local.admin.query<{ id: string }>("select id from cities where name = 'Austin' limit 1")).rows[0];
  const hikingEvent = (await local.admin.query<{ id: string }>("select id from categories where kind = 'event' and slug = 'hiking' limit 1")).rows[0];
  const outdoorsTribe = (await local.admin.query<{ id: string }>("select id from categories where kind = 'tribe' and slug = 'travel' limit 1")).rows[0];

  if (people[0] && people[1] && people[2]) {
    const req1 = await people[0].rpc<string>('send_friend_request', people[1].id, 'See you at Blue Door Coffee!');
    await people[1].rpc('respond_friend_request', req1, true);
    const req2 = await people[0].rpc<string>('send_friend_request', people[2].id, 'Always up for an Austin trail walk!');
    await people[2].rpc('respond_friend_request', req2, true);

    if (outdoorsTribe) {
      const tribeId = await people[0].rpc<string>('create_tribe', {
        name: 'Austin Hikers',
        description: 'Weekend trail walks around Lady Bird Lake and Barton Creek.',
        rules: 'Be kind. Stay on marked trails.',
        privacy: 'public',
        category_id: outdoorsTribe.id,
        join_approval: false,
        friend_ids: [people[1].id, people[2].id],
      });
      const t1 = await people[1].rpc<{ invitation_id: string | null }>('get_tribe', tribeId);
      if (t1.invitation_id) await people[1].rpc('respond_tribe_invitation', t1.invitation_id, true);
      const t2 = await people[2].rpc<{ invitation_id: string | null }>('get_tribe', tribeId);
      if (t2.invitation_id) await people[2].rpc('respond_tribe_invitation', t2.invitation_id, true);
    }

    if (austin) {
      const communityId = await people[0].rpc<string>('create_community', {
        name: 'Austin Coffee & Outdoors',
        description: 'Local Austin meetups for coffee and trails.',
        city_id: austin.id,
      });
      await people[1].rpc('set_community_membership', communityId, true);
      await people[1].rpc('create_community_post', communityId, 'Anyone hitting Blue Door Coffee before the greenbelt walk?');
    }

    if (hikingEvent) {
      const eStart = new Date(Date.now() + 48 * 3_600_000).toISOString();
      const eEnd = new Date(Date.now() + 50 * 3_600_000).toISOString();
      const eventId = await people[0].rpc<string>('save_event', {
        title: 'Barton Creek Morning Hike',
        category_id: hikingEvent.id,
        description: 'Easy 4-mile loop followed by iced coffee nearby.',
        starts_at: eStart,
        ends_at: eEnd,
        registration_closes_at: eStart,
        venue_name: 'Barton Creek Greenbelt Trailhead',
        address: '3755 S Capital of Texas Hwy, Austin, TX',
        latitude: 30.244,
        longitude: -97.798,
        total_seats: 12,
        waitlist_enabled: true,
        visibility: 'public',
        cost_amount: 10,
        instructions: 'Bring water and comfortable shoes.',
        allow_referrals: true,
        publish: true,
      }, null);
      await people[1].rpc('join_event', eventId);
    }
  }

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
  if (people[0] && people[1] && people[2]) {
    const direct = await people[0].rpc<string>('open_direct', people[1].id);
    await people[1].rpc('send_message', {
      conversation_id: direct,
      body: 'Trailhead at 8:00 AM on Saturday?',
    });
    const completed = await people[0].rpc<{ id: string }>('start_call', direct, 'voice');
    await people[1].rpc('answer_call', completed.id);
    await people[0].rpc('end_call', completed.id, 'ended');
    const missed = await people[1].rpc<{ id: string }>('start_call', direct, 'video');
    await people[1].rpc('end_call', missed.id, 'missed');

    const mutedChat = await people[0].rpc<string>('open_direct', people[2].id);
    await people[0].rpc('mute_conversation', mutedChat, 24);
    const settings = await people[0].rpc<{
      preferences: { category: string; push: boolean; in_app: boolean; email: boolean }[];
    }>('get_notification_settings');
    await people[0].rpc('save_notification_settings', {
      preferences: settings.preferences.map((pref) => ({
        ...pref,
        email: pref.category === 'events' || pref.category === 'system',
      })),
      settings: {
        sound_enabled: true,
        sound: 'default',
        quiet_from: '22:00',
        quiet_to: '07:00',
        timezone: 'America/Chicago',
      },
    });
    await local.admin.query(
      "select private.notify($1, 'system', 'system_announcement', $2::jsonb, 'demo:system:austin-weekend')",
      [
        people[0].id,
        JSON.stringify({
          title: 'Austin weekend meetups',
          body: 'New Table Talks are open around South Congress this weekend.',
        }),
      ],
    );
  }

  return ids;
}

export async function removeDemo(local: LocalDb): Promise<number> {
  await local.admin.query("delete from communities c using auth.users u where c.created_by = u.id and u.email like 'demo\\_%'");
  const r = await local.admin.query("delete from auth.users where email like 'demo\\_%'");
  return r.rowCount ?? 0;
}
