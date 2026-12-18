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
  tokens: string[];
};

const COPY: Record<string, { title: string; body: string }> = {
  table_talk_new: { title: 'Table Talk nearby', body: "Someone's table is open — join in!" },
  table_talk_interested: { title: 'Table Talk interest', body: 'Someone is interested in your Table Talk.' },
  table_talk_requested: { title: 'Table Talk request', body: 'Someone asked to join your Table Talk.' },
  table_talk_joined: { title: 'Table Talk update', body: 'Someone joined your Table Talk.' },
  table_talk_accepted: { title: "You're in!", body: 'Your request to join the Table Talk was approved.' },
  table_talk_declined: { title: 'Table Talk update', body: 'Your request to join was declined.' },
  table_talk_ended: { title: 'Table Talk ended', body: 'The host ended the Table Talk.' },
  table_talk_expired: { title: 'Table Talk expired', body: 'This Table Talk has ended.' },
  table_talk_cancelled: { title: 'Table Talk cancelled', body: 'The host cancelled this Table Talk.' },
};

const APP_NAME = Deno.env.get('APP_NAME') || 'Tribeo';

const isExpoToken = (token: string) => /^ExponentPushToken\[.+\]$|^ExpoPushToken\[.+\]$/.test(token);

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    return new Response(JSON.stringify({ error: 'missing_env' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let totalDelivered = 0;

  for (let i = 0; i < 50; i++) {
    const { data, error } = await admin.rpc('drain_table_talk_broadcasts', { p_max_jobs: 10, p_chunk_size: 100 });
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    const res = data as { jobs?: number; delivered?: number } | null;
    totalDelivered += res?.delivered ?? 0;
    if (!res?.jobs) break;
  }

  let pushSent = 0;
  const { data: pending, error: pendErr } = await admin.rpc('pending_push_deliveries', { p_limit: 100 });
  if (!pendErr && Array.isArray(pending) && pending.length > 0) {
    const items = pending as PendingPush[];
    const results: { log_id: string; ok: boolean; error?: string }[] = [];
    const messages: { logId: string; payload: Record<string, unknown> }[] = [];

    for (const item of items) {
      const validTokens = item.tokens.filter(isExpoToken);
      if (!validTokens.length) {
        results.push({ log_id: item.log_id, ok: false, error: 'no_push_token' });
        continue;
      }
      const copy = COPY[item.type] ?? { title: APP_NAME, body: 'You have a new update.' };
      for (const to of validTokens) {
        messages.push({
          logId: item.log_id,
          payload: {
            to,
            title: copy.title,
            body: copy.body,
            sound: item.sound_enabled ? 'default' : null,
            data: { category: item.category, type: item.type, ...item.data },
          },
        });
      }
    }

    if (messages.length > 0) {
      try {
        const resp = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(messages.map((m) => m.payload)),
        });
        const body = (await resp.json().catch(() => ({}))) as { data?: { status: string; message?: string }[] };
        const tickets = Array.isArray(body.data) ? body.data : [];
        const byLog = new Map<string, { ok: boolean; error?: string }>();
        messages.forEach((m, idx) => {
          const ticket = tickets[idx];
          const ok = resp.ok && ticket?.status === 'ok';
          const prev = byLog.get(m.logId);
          if (!prev || ok) {
            byLog.set(m.logId, { ok, error: ok ? undefined : ticket?.message ?? `http_${resp.status}` });
          }
        });
        for (const [log_id, status] of byLog.entries()) {
          if (status.ok) pushSent += 1;
          results.push({ log_id, ...status });
        }
      } catch (e) {
        for (const m of messages) {
          results.push({ log_id: m.logId, ok: false, error: e instanceof Error ? e.message : 'push_error' });
        }
      }
    }

    if (results.length > 0) {
      await admin.rpc('mark_push_deliveries', { p_results: results });
    }
  }

  return new Response(JSON.stringify({ ok: true, delivered: totalDelivered, pushSent }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});

