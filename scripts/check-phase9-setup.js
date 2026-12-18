const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const checks = [];

function check(label, ok, fix) {
  checks.push({ label, ok, fix });
}

function envHas(file, name) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) return false;
  return fs
    .readFileSync(full, 'utf8')
    .split('\n')
    .some((line) => line.startsWith(`${name}=`) && line.slice(name.length + 1).trim().length > 0);
}

check(
  'EAS project ID set',
  envHas('.env.local', 'EXPO_PUBLIC_EAS_PROJECT_ID') || Boolean(process.env.EXPO_PUBLIC_EAS_PROJECT_ID),
  'Run eas init and set EXPO_PUBLIC_EAS_PROJECT_ID',
);
check(
  'Android google-services.json present',
  fs.existsSync(path.join(root, 'google-services.json')),
  'Download it from Firebase and place it at the repo root',
);
check(
  'Custom notification sounds generated',
  ['chime', 'pop', 'bell', 'gentle'].every((name) =>
    fs.existsSync(path.join(root, 'assets', 'sounds', `${name}.wav`)),
  ),
  'Run npm run sounds:generate',
);
check(
  'Development build profile exists',
  fs.existsSync(path.join(root, 'eas.json')),
  'Create eas.json with a development profile',
);

let failed = 0;
for (const item of checks) {
  console.log(`${item.ok ? 'PASS' : 'MISSING'} ${item.label}${item.ok ? '' : ` — ${item.fix}`}`);
  if (!item.ok) failed += 1;
}
console.log(
  'Server secrets to set in Supabase Edge Functions: CRON_SECRET, RESEND_API_KEY, RESEND_FROM_EMAIL, TURN_URL, TURN_SECRET, APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, FCM_SERVICE_ACCOUNT_JSON',
);
console.log(
  'Vault secrets for cron migration 0030: tribeo_project_url, tribeo_cron_secret (enable pg_cron and pg_net first)',
);
process.exit(failed ? 1 : 0);
