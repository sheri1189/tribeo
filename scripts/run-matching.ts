/* Runs the matching module against the live pool for a city (or simulates with --dry). Local admin utility.
   Usage: npx tsx scripts/run-matching.ts <CityName> [--dry] [--seed=N] */
import { connect } from './_db';
import { formGroups } from '../src/features/matching';
import { toCandidate, groupsPayload } from '../src/features/matching/adapter';

(async () => {
  const city = process.argv[2] ?? 'New York';
  const dry = process.argv.includes('--dry');
  const seed = Number((process.argv.find((a) => a.startsWith('--seed=')) ?? '--seed=1').split('=')[1]);
  const { client } = await connect();
  try {
    const c = (await client.query('select id from cities where name=$1', [city])).rows[0];
    if (!c) throw new Error(`unknown city ${city}`);
    const labels = new Map((await client.query('select slug,label from interests_catalog')).rows.map((r) => [r.slug, r.label]));
    const rows = (await client.query('select match_pool_candidates($1) as j', [c.id])).rows[0].j as Record<string, unknown>[];
    const pool = rows.map(toCandidate);
    const result = formGroups(pool, { seed });
    console.log(`${city}: pool ${pool.length} → ${result.groups.length} groups, ${result.unmatched.length} unmatched`);
    result.groups.forEach((g, i) => console.log(`  #${i + 1} [${g.type}] score ${g.score}  mean ${g.meanPair}  weakest ${g.minPair}  ${g.memberIds.map((id) => pool.find((p) => p.id === id)!.firstName).join(', ')}`));
    if (!dry && result.groups.length) {
      const run = (await client.query(`insert into matching_runs (city_id, status) values ($1,'requested') returning id`, [c.id])).rows[0].id;
      const n = (await client.query('select create_circles_from_groups($1,$2,$3) as n', [c.id, JSON.stringify(groupsPayload(result, pool, (s) => labels.get(s) ?? s)), run])).rows[0].n;
      console.log(`created ${n} circles (invites sent)`);
    }
  } finally {
    await client.end();
  }
})().catch((e) => { console.error('ERROR', e.message ?? e); process.exit(1); });
