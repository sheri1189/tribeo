/** Lists media past retention; add --apply to delete it. npm run media:purge [-- --apply] */
import { createClient } from '@supabase/supabase-js';
import { connect } from './_db';

async function main() {
  const { client } = await connect();
  const rows = (await client.query('select bucket, path from expired_media()')).rows as { bucket: string; path: string }[];
  await client.end();
  console.log(`${rows.length} file(s) past retention`);
  if (!process.argv.includes('--apply')) {
    if (rows.length) console.log('Nothing deleted. Run again with --apply to delete.');
    return;
  }
  const admin = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  for (const bucket of ['responses', 'voice']) {
    const paths = rows.filter((r) => r.bucket === bucket).map((r) => r.path);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
  }
  console.log('deleted');
}

void main();
