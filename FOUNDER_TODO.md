# Founder TODO — External Setup & Credentials

External services, keys, and manual console steps required before production launch. Never commit real secrets to git; store client-safe values in `.env.local` (`EXPO_PUBLIC_*`) and server secrets in `.env.secrets` / Supabase Edge Function secrets.

## 1. Supabase Cloud & Database
- Create or prepare the target Supabase project following `PRODUCTION_MIGRATION_RUNBOOK.md`.
- Enable `pg_cron` and `pg_net` extensions when running on cloud Supabase.
- Deploy Edge Functions (`supabase/functions/*`) and set `APP_NAME` (default `Tribeo`) plus `SUPABASE_SERVICE_ROLE_KEY` in Edge Function environment secrets.

## 2. Authentication (Google OAuth & Email Templates)
- Create a Google Cloud OAuth 2.0 client (Web + Android + iOS) and enable the Google provider in Supabase Auth.
- Add `tribeo://auth/callback` to Supabase Auth Redirect URLs.
- Update the Supabase Auth **Confirm signup** email template to include `{{ .Token }}` (6-digit code) alongside the confirmation link.
- Configure custom SMTP / Resend in Supabase Auth for production email deliverability.

## 3. Invitations & Deep Linking
- Provision a web domain for invitation landing pages and set `EXPO_PUBLIC_INVITE_BASE_URL` and `INVITE_BASE_URL`.
- Host Apple App Site Association (`apple-app-site-association`) and Android Digital Asset Links (`assetlinks.json`) for Universal Links / App Links.

## 4. Social Contact Adapters (Facebook & Instagram)
- Create a Meta Developer app, configure OAuth redirect URI, and set `META_APP_ID` and `META_APP_SECRET` in Edge Function secrets.

## 5. Push Notifications, Email, Calls and Mobile Builds

### Supabase deployment and scheduling
- Apply migrations through `0030_phase9_fcm_cron.sql` using the production runbook. Do not edit applied migrations.
- Deploy Edge Functions `deliver-notifications`, `ice-servers`, and `table-talk-broadcast` (plus the existing functions).
- Set Edge Function secrets by name: `APP_NAME`, `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `STUN_URLS`, `TURN_URL`, `TURN_SECRET`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY` (the `.p8` contents), `APNS_BUNDLE_ID` (`app.tribeo.mobile`), and `APNS_ENV` (`production` or `sandbox`). `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase. Never commit secret values.
- Enable `pg_cron` and `pg_net`, store Vault secrets `tribeo_project_url` (your Supabase project URL) and `tribeo_cron_secret` (same value as the `CRON_SECRET` Edge Function secret), then apply migration `0030`, which schedules `tribeo-deliver-notifications` and `tribeo-table-talk-broadcast` every minute automatically. Client actions also trigger delivery, but cron is required for retries, quiet-hours release, receipts, and users who are offline.
- Confirm the `tribeo-expire-calls` pg_cron job exists after migration `0028` when `pg_cron` is enabled. Schedule `table-talk-broadcast` every minute with the same cron secret if Table Talk broadcasts must drain while no client is active.

### Expo, FCM and APNs
- Run `eas init`, then set the real project ID as `EXPO_PUBLIC_EAS_PROJECT_ID` in EAS environment variables and local `.env.local`. Do not invent an ID. `app.config.js` exposes it as `extra.eas.projectId` for Expo push-token registration.
- Keep bundle ID / Android package as `app.tribeo.mobile` in Apple Developer, Google Play, Firebase, and EAS.
- Android: create the Firebase Android app, download `google-services.json` to the repo root for the build, and upload the FCM v1 service-account JSON through `eas credentials`. `app.config.js` picks up `google-services.json` automatically when present. Expo push credentials belong in EAS; Supabase does not need the FCM service account.
- iOS: create the Apple App ID, upload an APNs `.p8` key with its Key ID and Team ID through `eas credentials`, and enable Push Notifications for the bundle ID. Add `GoogleService-Info.plist` at the repo root only if Firebase iOS services are used; `app.config.js` picks it up automatically.
- Send a test push to a real Android and a real iPhone in foreground, background, and killed states. Confirm tap deep links, badge count, Android `default`/`calls` channels, and Expo receipt cleanup for an uninstalled app.

### Resend email
- Verify the sending domain in Resend and publish SPF, DKIM, and DMARC DNS records.
- Set `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` such as `Tribeo <notifications@your-domain>` as Edge Function secrets.
- Without either value, notification email is deferred without burning retries; it will send after configuration and the next delivery run. Configure Supabase Auth SMTP separately for auth email.

### TURN/coturn for calls
- Provision coturn on a public host. Set `static-auth-secret` to the same value as the `TURN_SECRET` Edge Function secret; the `ice-servers` function mints time-limited HMAC-SHA1 credentials.
- Set `TURN_URL` to a comma-separated list such as `turn:turn.your-domain:3478,turns:turn.your-domain:5349` and `STUN_URLS` to your STUN URLs. Set client-safe `EXPO_PUBLIC_STUN_URLS` for fallback.
- Configure coturn `realm`, `external-ip`/NAT correctly, open UDP/TCP 3478, TLS 5349, and the relay UDP port range, and install a valid TLS certificate for `turns:`. Budget for relay bandwidth; TURN traffic is not free.
- Test ICE with a TURN-only client on restrictive Wi-Fi/mobile networks and confirm one-to-one and group calls connect with audio/video both ways.

### Development build and native call presentation
- `expo-dev-client` is installed. Build with `eas build --profile development`, install on real iOS/Android devices, and test calls there. Expo Go cannot provide the WebRTC native module or reliable Android remote-push behavior.
- Native call UI is implemented with `react-native-callkeep` (iOS CallKit, Android Telecom), PushKit VoIP registration through `plugins/withVoipPush.js`, and an APNs VoIP sender in `deliver-notifications` with Expo push fallback. Enable the VoIP/Push Notifications capabilities for the App ID, set the `APNS_*` Edge Function secrets above, complete the Google Play `USE_FULL_SCREEN_INTENT` declaration, and QA on real devices. Killed Android apps wake through direct FCM data messages (`FCM_SERVICE_ACCOUNT_JSON` Edge Function secret, or `FCM_PROJECT_ID`/`FCM_CLIENT_EMAIL`/`FCM_PRIVATE_KEY`) showing a Notifee full-screen call notification; `google-services.json` must be in the build.
- Custom notification sounds (`chime`, `pop`, `bell`, `gentle`) are generated by `scripts/generate-sounds.js` during `npm install`, registered in the `expo-notifications` plugin config, and sent by the worker with Android per-sound channels. Rebuild the development/production app after pulling so the sound files are bundled; older installed builds fall back to the default sound.
- Run `npm run check:phase9` to verify local Phase 9 setup (EAS project ID, `google-services.json`, generated sounds, dev-build profile).
- Group calls use adaptive mesh video up to 8 people. If calls must grow beyond 8 or bandwidth becomes a problem, add an SFU (LiveKit Cloud/self-hosted LiveKit or mediasoup) as a hosting upgrade; it is beyond the Phase 9 spec cap and needs its own server budget.
- Real-device QA: permission denial/retry, incoming accept/reject, mute/camera/switch/speaker, Bluetooth/earpiece routing, network loss/reconnect, app kill during active call, group call with 8 people, quiet hours, muted chats/Tribes, and Urdu RTL.

## 6. AI
- Set `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `AI_PROVIDER_ORDER`, `GEMINI_MODEL`, and `OPENROUTER_MODEL` in server secrets when the AI phase is deployed.

## 7. Legal Review
- Have a qualified lawyer review the Terms of Service, Privacy Policy, and Community Guidelines drafts before public release.

