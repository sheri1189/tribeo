import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_STUN = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];

async function hmacSha1Base64(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  const bytes = new Uint8Array(sig);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  const auth = req.headers.get('Authorization') ?? '';
  if (!supabaseUrl || !anonKey || !auth.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const stunRaw = Deno.env.get('STUN_URLS') || Deno.env.get('EXPO_PUBLIC_STUN_URLS') || '';
  const stunUrls = stunRaw ? stunRaw.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_STUN;
  const iceServers: { urls: string | string[]; username?: string; credential?: string }[] = [{ urls: stunUrls }];

  const turnUrl = Deno.env.get('TURN_URL')?.trim() || '';
  const turnSecret = Deno.env.get('TURN_SECRET')?.trim() || '';
  if (turnUrl && turnSecret) {
    const expiry = Math.floor(Date.now() / 1000) + 43_200;
    const username = `${expiry}:${userData.user.id}`;
    const credential = await hmacSha1Base64(turnSecret, username);
    iceServers.push({
      urls: turnUrl.split(',').map((s) => s.trim()).filter(Boolean),
      username,
      credential,
    });
  }

  return new Response(JSON.stringify({ iceServers, turnConfigured: Boolean(turnUrl && turnSecret) }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
