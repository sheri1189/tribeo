import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type PendingPush = {
  log_id: string;
  notification_id: string;
  user_id: string;
  category: string;
  type: string;
  data: Record<string, unknown>;
  attempts: number;
  sound_enabled: boolean;
  sound?: string;
  unread_count?: number;
  tokens: string[];
};

type PendingEmail = {
  log_id: string;
  notification_id: string;
  user_id: string;
  email: string;
  first_name: string | null;
  category: string;
  type: string;
  data: Record<string, unknown>;
  attempts: number;
};

type PushResult = {
  log_id: string;
  ok: boolean;
  defer?: boolean;
  error?: string;
  bad_tokens?: string[];
  tickets?: { id: string; token: string }[];
};

const APP_NAME = Deno.env.get('APP_NAME') || 'Tribeo';
const isExpoToken = (token: string) => /^ExponentPushToken\[.+\]$|^ExpoPushToken\[.+\]$/.test(token);

const COPY: Record<string, { title: string; body: string }> = {
  friend_request: { title: "New friend request", body: "Someone sent you a friend request." },
  friend_accepted: { title: "Friend request accepted", body: "You have a new friend." },
  invitation_registered: { title: "Your friend joined", body: "Someone you invited just signed up." },
  invitation_accepted: { title: "Invitation accepted", body: "Your friend accepted your invitation." },
  new_follower: { title: "New follower", body: "Someone started following you." },
  follow_request: { title: "Follow request", body: "Someone asked to follow you." },
  follow_accepted: { title: "Follow approved", body: "Your follow request was approved." },
  message: { title: "New message", body: "You received a new message." },
  mention: { title: "You were mentioned", body: "Someone mentioned you in chat." },
  group_added: { title: "Added to a group", body: "You were added to a group chat." },
  tribe_invite: { title: "Tribe invitation", body: "You were invited to join a Tribe." },
  tribe_join_request: { title: "Tribe join request", body: "Someone requested to join your Tribe." },
  tribe_joined: { title: "New Tribe member", body: "Someone joined your Tribe." },
  tribe_approved: { title: "Tribe request approved", body: "You were approved to join a Tribe." },
  tribe_role: { title: "Tribe role updated", body: "Your role in a Tribe changed." },
  tribe_activity: { title: "Tribe activity", body: "Something new was shared in your Tribe." },
  event_invite: { title: "Event invitation", body: "You were invited to an event." },
  event_joined: { title: "New attendee", body: "Someone joined your event." },
  event_updated: { title: "Event updated", body: "An event you joined has updated details." },
  event_removed: { title: "Event update", body: "You were removed from an event roster." },
  waitlist_promoted: { title: "Spot opened up", body: "You moved off the waiting list and are going." },
  attendance_cancelled: { title: "Attendance cancelled", body: "An attendee cancelled their spot." },
  event_cancelled: { title: "Event cancelled", body: "The host cancelled this event." },
  referral_request: { title: "Bring-a-Friend request", body: "An attendee asked to bring a friend." },
  referral_approved: { title: "Friend invite approved", body: "Your Bring-a-Friend request was approved." },
  referral_declined: { title: "Friend invite declined", body: "Your Bring-a-Friend request was declined." },
  table_talk_new: { title: "Table Talk nearby", body: "A table near you is open. Join in." },
  table_talk_interested: { title: "Table Talk interest", body: "Someone is interested in your Table Talk." },
  table_talk_requested: { title: "Table Talk request", body: "Someone asked to join your Table Talk." },
  table_talk_joined: { title: "Table Talk update", body: "Someone joined your Table Talk." },
  table_talk_accepted: { title: "You are in", body: "Your request to join the Table Talk was approved." },
  table_talk_declined: { title: "Table Talk update", body: "Your request to join was declined." },
  table_talk_ended: { title: "Table Talk ended", body: "The host ended the Table Talk." },
  table_talk_expired: { title: "Table Talk expired", body: "This Table Talk has ended." },
  table_talk_cancelled: { title: "Table Talk cancelled", body: "The host cancelled this Table Talk." },
  call_incoming: { title: "Incoming call", body: "Tap to answer." },
  call_missed: { title: "Missed call", body: "You missed a call." }
};

function messageCopy(type: string, data: Record<string, unknown>, channel: 'push' | 'email'): { title: string; body: string } {
  if (type === 'system_announcement') {
    return {
      title: typeof data.title === 'string' && data.title ? data.title : `${APP_NAME} announcement`,
      body: typeof data.body === 'string' && data.body ? data.body : 'You have a new system update.',
    };
  }
  const base = COPY[type] ?? { title: APP_NAME, body: 'You have a new update.' };
  if (channel === 'push' && (type === 'message' || type === 'mention')) {
    const preview = typeof data.preview === 'string' && data.preview ? data.preview : undefined;
    return { title: base.title, body: preview ?? base.body };
  }
  return base;
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'missing_env' }, 500);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const cronSecret = Deno.env.get('CRON_SECRET') || '';
  const providedCron = req.headers.get('x-cron-secret') || '';
  const auth = req.headers.get('Authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  let authorized = sameSecret(providedCron, cronSecret) || sameSecret(bearer, serviceKey);
  if (!authorized && bearer) {
    const { data, error } = await admin.auth.getUser(bearer);
    authorized = !error && Boolean(data.user);
  }
  if (!authorized) return json({ error: 'unauthorized' }, 401);

  let pushSent = 0;
  let emailSent = 0;
  let receiptsChecked = 0;

  const { data: receiptRows, error: receiptErr } = await admin.rpc('pending_push_receipts', { p_limit: 100 });
  if (receiptErr) return json({ error: 'receipt_lookup_failed' }, 500);
  if (Array.isArray(receiptRows) && receiptRows.length > 0) {
    const rows = receiptRows as { log_id: string; tickets: { id: string; token: string }[] }[];
    const ids = rows.flatMap((row) => (row.tickets ?? []).map((ticket) => ticket.id)).filter(Boolean);
    if (ids.length > 0) {
      try {
        const resp = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        });
        const body = (await resp.json().catch(() => ({}))) as {
          data?: Record<string, { status: string; details?: { error?: string } }>;
        };
        if (resp.ok && body.data) {
          const results = rows.map((row) => ({
            log_id: row.log_id,
            bad_tokens: (row.tickets ?? [])
              .filter((ticket) => body.data?.[ticket.id]?.details?.error === 'DeviceNotRegistered')
              .map((ticket) => ticket.token),
          }));
          const { error } = await admin.rpc('mark_push_receipts', { p_results: results });
          if (error) return json({ error: 'receipt_mark_failed' }, 500);
          receiptsChecked = results.length;
        }
      } catch {
        receiptsChecked = 0;
      }
    }
  }

  const { data: pendingPush, error: pushErr } = await admin.rpc('pending_push_deliveries', { p_limit: 100 });
  if (pushErr) return json({ error: 'push_lookup_failed' }, 500);
  if (Array.isArray(pendingPush) && pendingPush.length > 0) {
    const items = pendingPush as PendingPush[];
    const results = new Map<string, PushResult>();
    const outbound: { logId: string; token: string; payload: Record<string, unknown> }[] = [];

    for (const item of items) {
      const validTokens = [...new Set((item.tokens ?? []).filter(isExpoToken))];
      if (!validTokens.length) {
        results.set(item.log_id, { log_id: item.log_id, ok: false, defer: true, error: 'no_push_token' });
        continue;
      }
      const copy = messageCopy(item.type, item.data ?? {}, 'push');
      const isCall = item.type === 'call_incoming';
      for (const to of validTokens) {
        outbound.push({
          logId: item.log_id,
          token: to,
          payload: {
            to,
            title: copy.title,
            body: copy.body,
            sound: item.sound_enabled ? 'default' : null,
            badge: typeof item.unread_count === 'number' ? item.unread_count : undefined,
            priority: isCall ? 'high' : 'default',
            channelId: isCall ? 'calls' : 'default',
            ttl: isCall ? 60 : 86_400,
            collapseId: item.notification_id,
            data: { notification_id: item.notification_id, category: item.category, type: item.type, ...item.data },
          },
        });
      }
    }

    for (let start = 0; start < outbound.length; start += 100) {
      const chunk = outbound.slice(start, start + 100);
      try {
        const resp = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(chunk.map((message) => message.payload)),
        });
        const body = (await resp.json().catch(() => ({}))) as {
          data?: { status: string; id?: string; message?: string; details?: { error?: string } }[];
        };
        const tickets = Array.isArray(body.data) ? body.data : [];
        chunk.forEach((message, index) => {
          const ticket = tickets[index];
          const ok = resp.ok && ticket?.status === 'ok';
          const prev = results.get(message.logId) ?? { log_id: message.logId, ok: false, bad_tokens: [], tickets: [] };
          if (ticket?.details?.error === 'DeviceNotRegistered') prev.bad_tokens?.push(message.token);
          if (ok) {
            prev.ok = true;
            delete prev.error;
            if (ticket.id) prev.tickets?.push({ id: ticket.id, token: message.token });
          } else if (!prev.ok) {
            prev.error = ticket?.details?.error ?? ticket?.message ?? `http_${resp.status}`;
          }
          results.set(message.logId, prev);
        });
      } catch (error) {
        for (const message of chunk) {
          const prev = results.get(message.logId) ?? { log_id: message.logId, ok: false, bad_tokens: [], tickets: [] };
          if (!prev.ok) prev.error = error instanceof Error ? error.message : 'push_error';
          results.set(message.logId, prev);
        }
      }
    }

    const finalResults = [...results.values()];
    pushSent = finalResults.filter((result) => result.ok).length;
    if (finalResults.length > 0) {
      const { error } = await admin.rpc('mark_push_deliveries', { p_results: finalResults });
      if (error) return json({ error: 'push_mark_failed' }, 500);
    }
  }

  const { data: pendingEmails, error: emailErr } = await admin.rpc('pending_email_deliveries', { p_limit: 50 });
  if (emailErr) return json({ error: 'email_lookup_failed' }, 500);
  if (Array.isArray(pendingEmails) && pendingEmails.length > 0) {
    const items = pendingEmails as PendingEmail[];
    const resendKey = Deno.env.get('RESEND_API_KEY') || '';
    const resendFrom = Deno.env.get('RESEND_FROM_EMAIL') || '';
    const emailResults: { log_id: string; ok: boolean; defer?: boolean; error?: string }[] = [];

    for (const item of items) {
      if (!resendKey || !resendFrom) {
        emailResults.push({
          log_id: item.log_id,
          ok: false,
          defer: true,
          error: !resendKey ? 'missing_resend_api_key' : 'missing_resend_from_email',
        });
        continue;
      }
      const copy = messageCopy(item.type, item.data ?? {}, 'email');
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: resendFrom,
            to: [item.email],
            subject: `${APP_NAME}: ${copy.title}`,
            text: `${item.first_name ? `Hi ${item.first_name},\n\n` : ''}${copy.body}\n\nOpen ${APP_NAME} to view details.`,
          }),
        });
        if (resp.ok) {
          emailSent += 1;
          emailResults.push({ log_id: item.log_id, ok: true });
        } else {
          emailResults.push({ log_id: item.log_id, ok: false, error: `resend_http_${resp.status}` });
        }
      } catch (error) {
        emailResults.push({
          log_id: item.log_id,
          ok: false,
          error: error instanceof Error ? error.message : 'email_error',
        });
      }
    }

    if (emailResults.length > 0) {
      const { error } = await admin.rpc('mark_email_deliveries', { p_results: emailResults });
      if (error) return json({ error: 'email_mark_failed' }, 500);
    }
  }

  return json({ ok: true, pushSent, emailSent, receiptsChecked });
});
