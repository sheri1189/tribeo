// revenuecat-webhook: Circle Plus entitlement sync. Set the same value as REVENUECAT_WEBHOOK_SECRET in the RevenueCat
// dashboard's "Authorization header". App user ids are Supabase user ids. Deploy with --no-verify-jwt.
import { createClient } from 'npm:@supabase/supabase-js@2';

const secretKey: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'];
const GRANT = ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE'];
const REVOKE = ['EXPIRATION'];

Deno.serve(async (req) => {
  const expected = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!expected || req.headers.get('Authorization') !== expected) return new Response('forbidden', { status: 403 });
  const { event } = await req.json().catch(() => ({ event: null }));
  if (!event?.app_user_id || !(GRANT.includes(event.type) || REVOKE.includes(event.type))) return Response.json({ ignored: true });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey, { auth: { persistSession: false } });
  const { error } = await db.rpc('apply_entitlement', {
    p_user: event.app_user_id, p_product: 'plus_monthly', p_season: null, p_provider: 'revenuecat', p_ref: String(event.transaction_id ?? event.id),
    p_active: GRANT.includes(event.type), p_period_end: event.expiration_at_ms ? new Date(event.expiration_at_ms).toISOString() : null,
  });
  // A non-2xx makes RevenueCat retry.
  return error ? new Response(error.message, { status: 500 }) : Response.json({ ok: true });
});
