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

## 5. Push Notifications & Mobile Builds
- Configure FCM (Android `google-services.json` / service account `FCM_SERVICE_ACCOUNT_JSON`) and APNs (`APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`) in Expo/EAS and Supabase.
- Create an EAS project ID (`eas init`), configure Apple Developer and Google Play Console accounts, and build a development client (`eas build --profile development`) to test push notifications, WebRTC calls, and native modules (including adding `expo-document-picker` if native file picking for PDFs/docs outside web is enabled).

## 6. AI & Calls (Later Phases)
- Set `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `AI_PROVIDER_ORDER`, `GEMINI_MODEL`, and `OPENROUTER_MODEL` in server secrets.
- Provision a coturn / TURN server and set `TURN_URL` and `TURN_SECRET` in server secrets.

## 7. Legal Review
- Have a qualified lawyer review the Terms of Service, Privacy Policy, and Community Guidelines drafts before public release.

