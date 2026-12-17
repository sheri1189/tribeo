// livekit-token: issues a room token only when the database says the Circle has unlocked that call type.
// Secrets: LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL. Returns { configured: false } until they are set.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AccessToken, TrackSource } from 'npm:livekit-server-sdk@2';

const publishableKey: string = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')!)['default'];

Deno.serve(async (req) => {
  const authorization = req.headers.get('Authorization');
  if (!authorization) return new Response('unauthorized', { status: 401 });
  const { circle_id, mode } = await req.json().catch(() => ({}));
  if (typeof circle_id !== 'string' || (mode !== 'audio' && mode !== 'video')) return new Response('bad request', { status: 400 });

  // Runs as the caller, so membership and the Day-25 / Day-30 gates are enforced by video_access().
  const db = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey, { global: { headers: { Authorization: authorization } } });
  const { data: user } = await db.auth.getUser(authorization.replace('Bearer ', ''));
  const { data: access, error } = await db.rpc('video_access', { p_circle: circle_id });
  if (!user.user || error || !access?.[mode]) return new Response('forbidden', { status: 403 });

  const key = Deno.env.get('LIVEKIT_API_KEY'), secret = Deno.env.get('LIVEKIT_API_SECRET'), url = Deno.env.get('LIVEKIT_URL');
  if (!key || !secret || !url) return Response.json({ configured: false });

  const token = new AccessToken(key, secret, { identity: user.user.id, ttl: '1h' });
  token.addGrant({
    room: access.room, roomJoin: true, canSubscribe: true, canPublish: true,
    // Audio mini-calls cannot publish a camera track, whatever the client tries.
    canPublishSources: mode === 'audio' ? [TrackSource.MICROPHONE] : [TrackSource.MICROPHONE, TrackSource.CAMERA],
  });
  return Response.json({ configured: true, url, token: await token.toJwt() });
});
