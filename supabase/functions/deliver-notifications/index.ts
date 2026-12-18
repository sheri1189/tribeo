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

const APP_NAME = Deno.env.get('APP_NAME') || 'Tribeo';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || '';
const RESEND_FROM = Deno.env.get('RESEND_FROM_EMAIL') || `${APP_NAME} <notifications@tribeo.app>`;

const isExpoToken = (token: string) => /^ExponentPushToken\[.+\]$|^ExpoPushToken\[.+\]$/.test(token);

const COPY: Record<string, { title: string; body: string }> = {
  friend_request: { title: 'New friend request', body: 'Someone sent you a friend request.' },
  friend_accepted: { title: 'Friend request accepted', body: 'You have a new friend!' },
  invitation_registered: { title: 'Your friend joined!', body: 'Someone you invited just signed up.' },
  invitation_accepted: { title: 'Invitation accepted', body: 'Your friend accepted your invitation.' },
  follower: { title: 'New follower', body: 'Someone started following you.' },
  follow_request: { title: 'Follow request', body: 'Someone asked to follow you.' },
  follow_accepted: { title: 'Follow approved', body: 'Your follow request was approved.' },
  message: { title: 'New message', body: 'You received a new message.' },
  mention: { title: 'You were mentioned', body: 'Someone mentioned you in chat.' },
  group_added: { title: 'Added to a group', body: 'You were added to a group chat.' },
  tribe_invite: { title: 'Tribe invitation', body: 'You were invited to join a Tribe.' },
  tribe_join_request: { title: 'Tribe join request', body: 'Someone requested to join your Tribe.' },
  tribe_joined: { title: 'New Tribe member', body: 'Someone joined your Tribe.' },
  tribe_approved: { title: 'Tribe request approved', body: 'You were approved to join a Tribe.' },
  tribe_role: { title: 'Tribe role updated', body: 'Your role in a Tribe changed.' },
  tribe_activity: { title: 'Tribe activity', body: 'Something new was shared in your Tribe.' },
  event_invite: { title: 'Event invitation', body: 'You were invited to an event.' },
  event_joined: { title: 'New attendee', body: 'Someone joined your event.' },
  event_updated: { title: 'Event updated', body: 'An event you joined has updated details.' },
  event_removed: { title: 'Event update', body: 'You were removed from an event roster.' },
  waitlist_promoted: { title: 'Spot opened up!', body: 'You moved off the waiting list and are going.' },
  attendance_cancelled: { title: 'Attendance cancelled', body: 'An attendee cancelled their spot.' },
  event_cancelled: { title: 'Event cancelled', body: 'The host cancelled this event.' },
  referral_request: { title: 'Bring-a-Friend request', body: 'An attendee asked to bring a friend.' },
  referral_approved: { title: 'Friend invite approved', body: 'Your Bring-a-Friend request was approved.' },
  referral_declined: { title: 'Friend invite declined', body: 'Your Bring-a-Friend request was declined.' },
  table_talk_new: { title: 'Table Talk nearby', body: "Someone's table is open — join in!" },
  table_talk_interested: { title: 'Table Talk interest', body: 'Someone is interested in your Table Talk.' },
  table_talk_requested: { title: 'Table Talk request', body: 'Someone asked to join your Table Talk.' },
  table_talk_joined: { title: 'Table Talk update', body: 'Someone joined your Table Talk.' },
  table_talk_accepted: { title: "You're in!", body: 'Your request to join the Table Talk was approved.' },
  table_talk_declined: { title: 'Table Talk update', body: 'Your request to join was declined.' },
  table_talk_ended: { title: 'Table Talk ended', body: 'The host ended the Table Talk.' },
  table_talk_expired: { title: 'Table Talk expired', body: 'This Table Talk has ended.' },
  table_talk_cancelled: { title: 'Table Talk cancelled', body: 'The host cancelled this Table Talk.' },
  call_incoming: { title: 'Incoming call', body: 'Tap to answer.' },
  call_missed: { title: 'Missed call', body: 'You missed a call.' },
};

function messageCopy(type: string, data: Record<string, unknown>): { title: string; body: string } {
  if (type === 'system_announcement') {
    return {
      title: typeof data.title === 'string' && data.title ? data.title : `${APP_NAME} Announcement`,
      body: typeof data.body === 'string' && data.body ? data.body : 'You have a new system update.',
    };
  }
  if (type === 'message' || type === 'mention') {
    const preview = typeof data.preview === 'string' && data.preview ? data.preview : undefined;
    const base = COPY[type] ?? { title: APP_NAME, body: 'New message' };
    return { title: base.title, body: preview ?? base.body };
  }
  return COPY[type] ?? { title: APP_NAME, body: 'You have a new update.' };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    return new Response(JSON.stringify({ error: 'missing_env' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let pushSent = 0;
  let emailSent = 0;

  const { data: pendingPush } = await admin.rpc('pending_push_deliveries', { p_limit: 100 });
  if (Array.isArray(pendingPush) && pendingPush.length > 0) {
    const items = pendingPush as PendingPush[];
    const results: { log_id: string; ok: boolean; error?: string; bad_tokens?: string[] }[] = [];
    const outbound: { logId: string; token: string; payload: Record<string, unknown> }[] = [];

    for (const item of items) {
      const validTokens = (item.tokens ?? []).filter(isExpoToken);
      if (!validTokens.length) {
        results.push({ log_id: item.log_id, ok: false, error: 'no_push_token' });
        continue;
      }
      const copy = messageCopy(item.type, item.data ?? {});
      const isCall = item.type === 'call_incoming';
      for (const to of validTokens) {
        outbound.push({
          logId: item.log_id,
          token: to,
          payload: {
            to,
            title: copy.title,
            body: copy.body,
            sound: item.sound_enabled ? (item.sound && item.sound !== 'default' ? item.sound : 'default') : null,
            priority: isCall ? 'high' : 'default',
            channelId: isCall ? 'calls' : 'default',
            data: { category: item.category, type: item.type, ...item.data },
          },
        });
      }
    }

    if (outbound.length > 0) {
      try {
        const resp = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(outbound.map((m) => m.payload)),
        });
        const body = (await resp.json().catch(() => ({}))) as {
          data?: { status: string; message?: string; details?: { error?: string } }[];
        };
        const tickets = Array.isArray(body.data) ? body.data : [];
        const byLog = new Map<string, { ok: boolean; error?: string; bad: string[] }>();

        outbound.forEach((m, idx) => {
          const ticket = tickets[idx];
          const ok = resp.ok && ticket?.status === 'ok';
          const invalid = ticket?.details?.error === 'DeviceNotRegistered' || ticket?.details?.error === 'InvalidCredentials';
          const prev = byLog.get(m.logId) ?? { ok: false, bad: [] };
          if (invalid) prev.bad.push(m.token);
          if (ok) prev.ok = true;
          else if (!prev.ok) prev.error = ticket?.message ?? `http_${resp.status}`;
          byLog.set(m.logId, prev);
        });

        for (const [log_id, state] of byLog.entries()) {
          if (state.ok) pushSent += 1;
          results.push({ log_id, ok: state.ok, error: state.error, bad_tokens: state.bad });
        }
      } catch (e) {
        for (const m of outbound) {
          results.push({ log_id: m.logId, ok: false, error: e instanceof Error ? e.message : 'push_error' });
        }
      }
    }

    if (results.length > 0) {
      await admin.rpc('mark_push_deliveries', { p_results: results });
    }
  }

  const { data: pendingEmails } = await admin.rpc('pending_email_deliveries', { p_limit: 50 });
  if (Array.isArray(pendingEmails) && pendingEmails.length > 0) {
    const items = pendingEmails as PendingEmail[];
    const emailResults: { log_id: string; ok: boolean; error?: string }[] = [];

    for (const item of items) {
      if (!RESEND_API_KEY) {
        emailResults.push({ log_id: item.log_id, ok: false, error: 'missing_resend_api_key' });
        continue;
      }
      const copy = messageCopy(item.type, item.data ?? {});
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: RESEND_FROM,
            to: [item.email],
            subject: `${APP_NAME}: ${copy.title}`,
            text: `${item.first_name ? `Hi ${item.first_name},\n\n` : ''}${copy.body}\n\nOpen ${APP_NAME} to view details.`,
          }),
        });
        if (resp.ok) {
          emailSent += 1;
          emailResults.push({ log_id: item.log_id, ok: true });
        } else {
          const msg = await resp.text().catch(() => `http_${resp.status}`);
          emailResults.push({ log_id: item.log_id, ok: false, error: msg.slice(0, 280) });
        }
      } catch (e) {
        emailResults.push({ log_id: item.log_id, ok: false, error: e instanceof Error ? e.message : 'email_error' });
      }
    }

    if (emailResults.length > 0) {
      await admin.rpc('mark_email_deliveries', { p_results: emailResults });
    }
  }

  return new Response(JSON.stringify({ ok: true, pushSent, emailSent }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
