import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type Provider = 'facebook' | 'instagram';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const appId = Deno.env.get('META_APP_ID');
  const appSecret = Deno.env.get('META_APP_SECRET');

  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'missing_env' }, 500);

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return json({ error: 'not_signed_in' }, 401);

  const body = (await req.json().catch(() => ({}))) as {
    action?: 'start' | 'exchange';
    provider?: Provider;
    redirect_uri?: string;
    code?: string;
    state?: string;
  };

  const provider = body.provider;
  if (provider !== 'facebook' && provider !== 'instagram') return json({ error: 'invalid_provider' }, 400);

  if (!appId || !appSecret) {
    return json({
      configured: false,
      error: 'not_configured',
      limitation:
        provider === 'facebook'
          ? 'Meta App credentials are not configured yet. Even when connected, Facebook only shares friends who also use this app and grant permission.'
          : 'Meta App credentials are not configured yet. Instagram does not provide follower or following lists through the official API.',
    });
  }

  const redirectUri = body.redirect_uri ?? '';

  if (body.action === 'start') {
    const state = crypto.randomUUID();
    const authUrl =
      provider === 'facebook'
        ? `https://www.facebook.com/v21.0/dialog/oauth?client_id=${encodeURIComponent(appId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=${encodeURIComponent('public_profile,user_friends')}&response_type=code`
        : `https://api.instagram.com/oauth/authorize?client_id=${encodeURIComponent(appId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=${encodeURIComponent('user_profile')}&response_type=code`;
    return json({ configured: true, authUrl, state });
  }

  if (body.action === 'exchange' && body.code) {
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    try {
      let accessToken = '';
      let expiresIn = 3600;
      let providerUserId = '';
      let friendIds: string[] = [];

      if (provider === 'facebook') {
        const tokenUrl = `https://graph.facebook.com/v21.0/oauth/access_token?client_id=${encodeURIComponent(appId)}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${encodeURIComponent(appSecret)}&code=${encodeURIComponent(body.code)}`;
        const tokenRes = await fetch(tokenUrl);
        const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number; error?: { message?: string } };
        if (!tokenRes.ok || !tokenJson.access_token) {
          return json({ error: tokenJson.error?.message ?? 'oauth_exchange_failed' }, 400);
        }
        accessToken = tokenJson.access_token;
        expiresIn = tokenJson.expires_in ?? 3600;

        const meRes = await fetch(`https://graph.facebook.com/v21.0/me?fields=id&access_token=${encodeURIComponent(accessToken)}`);
        const meJson = (await meRes.json()) as { id?: string };
        if (!meJson.id) return json({ error: 'profile_fetch_failed' }, 400);
        providerUserId = meJson.id;

        const friendsRes = await fetch(`https://graph.facebook.com/v21.0/me/friends?limit=500&access_token=${encodeURIComponent(accessToken)}`);
        if (friendsRes.ok) {
          const friendsJson = (await friendsRes.json()) as { data?: { id: string }[] };
          friendIds = (friendsJson.data ?? []).map((f) => f.id).filter(Boolean);
        }
      } else {
        const form = new URLSearchParams({
          client_id: appId,
          client_secret: appSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code: body.code,
        });
        const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson = (await tokenRes.json()) as { access_token?: string; user_id?: string | number };
        if (!tokenRes.ok || !tokenJson.access_token || !tokenJson.user_id) {
          return json({ error: 'oauth_exchange_failed' }, 400);
        }
        accessToken = tokenJson.access_token;
        providerUserId = String(tokenJson.user_id);
      }

      const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
      const { data: saved, error: saveErr } = await admin.rpc('save_social_connection', {
        p_user: userData.user.id,
        p_provider: provider,
        p_provider_user_id: providerUserId,
        p_token: accessToken,
        p_expires_at: expiresAt,
        p_friend_provider_ids: friendIds,
      });
      if (saveErr) return json({ error: saveErr.message }, 500);

      return json({
        configured: true,
        ...(saved as Record<string, unknown>),
        limitation:
          provider === 'facebook'
            ? 'Facebook only returns friends who also use this app and allow friend discovery.'
            : 'Instagram connected. Instagram does not share follower or following lists with third-party apps; use external invites or phone contacts to connect.',
      });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'oauth_error' }, 500);
    }
  }

  return json({ error: 'invalid_action' }, 400);
});
