#!/usr/bin/env node
/* Fails if a Supabase secret key or a service-role JWT appears in any git-tracked / staged file.
   Never prints the matched value. */
const { execSync } = require('node:child_process');
const fs = require('node:fs');

const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
  .filter((f) => !f.startsWith('node_modules/') && !/\.(png|jpg|jpeg|gif|ico|webp|ttf|otf|lock)$/i.test(f));

const SB_SECRET = /sb_secret_[A-Za-z0-9_-]{8,}/;
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
let bad = 0;

for (const f of files) {
  if (f === 'scripts/check-secrets.js') continue;
  let txt;
  try {
    txt = fs.readFileSync(f, 'utf8');
  } catch {
    continue;
  }
  if (SB_SECRET.test(txt)) {
    console.error(`[secrets] sb_secret_ key found in ${f}`);
    bad++;
  }
  for (const m of txt.match(JWT) || []) {
    try {
      const payload = JSON.parse(Buffer.from(m.split('.')[1], 'base64url').toString('utf8'));
      if (payload.role === 'service_role') {
        console.error(`[secrets] service_role JWT found in ${f}`);
        bad++;
      }
    } catch {
      /* not a JWT */
    }
  }
  if (/EXPO_PUBLIC_[A-Z_]*(SECRET|SERVICE_ROLE)/.test(txt)) {
    console.error(`[secrets] secret exposed via EXPO_PUBLIC_ prefix in ${f}`);
    bad++;
  }
}
if (bad) {
  console.error(`\n${bad} secret problem(s). Remove them before committing.`);
  process.exit(1);
}
console.log('check-secrets: ok');
