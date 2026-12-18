import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'missing_env' }, 500);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const auth = req.headers.get('Authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const cronSecret = Deno.env.get('CRON_SECRET') || '';
  let authorized = Boolean(cronSecret && req.headers.get('x-cron-secret') === cronSecret) || bearer === serviceKey;
  if (!authorized && bearer) {
    const { data, error } = await admin.auth.getUser(bearer);
    authorized = !error && Boolean(data.user);
  }
  if (!authorized) return json({ error: 'unauthorized' }, 401);

  let delivered = 0;
  for (let i = 0; i < 50; i++) {
    const { data, error } = await admin.rpc('drain_table_talk_broadcasts', { p_max_jobs: 10, p_chunk_size: 100 });
    if (error) return json({ error: 'broadcast_drain_failed' }, 500);
    const result = data as { jobs?: number; delivered?: number } | null;
    delivered += result?.delivered ?? 0;
    if (!result?.jobs) break;
  }

  const delivery = await fetch(`${url}/functions/v1/deliver-notifications`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: '{}',
  }).catch(() => null);

  return json({ ok: true, delivered, deliveryQueued: Boolean(delivery?.ok) });
});
