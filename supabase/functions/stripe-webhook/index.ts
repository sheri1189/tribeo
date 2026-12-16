// stripe-webhook: Season Pass entitlement sync from hosted checkout. The checkout session must carry
// metadata { user_id, season_id }. Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. Deploy with --no-verify-jwt.
import Stripe from 'npm:stripe';
import { createClient } from 'npm:@supabase/supabase-js@2';

const secretKey: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'];

Deno.serve(async (req) => {
  const key = Deno.env.get('STRIPE_SECRET_KEY'), signing = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!key || !signing) return new Response('not configured', { status: 503 });
  let event: Stripe.Event;
  try {
    event = await new Stripe(key).webhooks.constructEventAsync(await req.text(), req.headers.get('stripe-signature') ?? '', signing);
  } catch {
    return new Response('bad signature', { status: 400 });
  }
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return Response.json({ ignored: true });
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== 'paid' || !session.metadata?.user_id || !session.metadata.season_id) return Response.json({ ignored: true });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey, { auth: { persistSession: false } });
  const { error } = await db.rpc('apply_entitlement', {
    p_user: session.metadata.user_id, p_product: 'season_pass', p_season: session.metadata.season_id, p_provider: 'stripe', p_ref: session.id,
    p_active: true, p_amount: session.amount_total, p_currency: session.currency?.toUpperCase(),
  });
  return error ? new Response(error.message, { status: 500 }) : Response.json({ ok: true });
});
