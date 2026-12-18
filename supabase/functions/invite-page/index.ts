import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const token = url.searchParams.get('token') ?? parts[parts.length - 1] ?? '';

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const appName = Deno.env.get('APP_NAME') || 'Tribeo';
  const scheme = Deno.env.get('APP_SCHEME') || 'tribeo';

  if (!supabaseUrl || !anonKey || !token) {
    return new Response('Invitation not found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.rpc('invitation_preview', { p_token: token });
  const preview = data as { inviter_name?: string | null; message?: string | null; state?: string } | null;

  const deepLink = `${scheme}://invite/${encodeURIComponent(token)}`;
  const valid = !error && preview && preview.state === 'open';
  const headline = valid
    ? `${esc(preview.inviter_name || 'Someone')} invited you to ${esc(appName)}`
    : `This ${esc(appName)} invitation is no longer active`;
  const msg = valid && preview.message ? `<p class="msg">${esc(preview.message)}</p>` : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(appName)} Invitation</title>
  <style>
    body{font-family:Inter,system-ui,sans-serif;background:#0E0F14;color:#F4F5FA;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}
    .card{max-width:420px;width:100%;background:#1B1E2B;border:1px solid #2E3347;border-radius:20px;padding:28px;text-align:center}
    h1{font-size:22px;margin:0 0 12px}
    p{color:#B9BDD0;line-height:1.5;margin:0 0 20px}
    .msg{background:#242838;border-radius:14px;padding:14px;color:#F4F5FA}
    .btn{display:block;background:#5B3DF5;color:#fff;text-decoration:none;font-weight:600;padding:14px 20px;border-radius:14px;margin-bottom:10px}
    .sub{font-size:13px;color:#8B90A8}
  </style>
</head>
<body>
  <main class="card">
    <h1>${headline}</h1>
    ${msg}
    <a class="btn" href="${deepLink}">Open in ${esc(appName)}</a>
    <p class="sub">Find your tribe. Meet in real life.</p>
  </main>
</body>
</html>`;

  return new Response(html, { status: valid ? 200 : 410, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
});
