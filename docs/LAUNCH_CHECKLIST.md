# Launch checklist

## Must do before any real user

- [ ] Use a **fresh production Supabase project**, or clean this one: `npm run demo:remove` (demo accounts have a password written in this repo)
- [ ] `app_config.dev_mode` = `false` (otherwise anyone signed in can make themselves admin)
- [ ] `app_config.dev_auto_approve_verification` = `false` (otherwise every selfie is approved automatically)
- [ ] `app_config.payments_mock` = `false` (otherwise the Season Pass is free)
- [ ] `app_config.time_machine` reset to normal speed
- [ ] `EXPO_PUBLIC_DEV_TOOLS` not set in production builds
- [ ] Turn "Confirm email" back on; set redirect URLs
- [ ] Deploy `moderate-content` with `ANTHROPIC_API_KEY` and schedule it; until then photos are not screened
- [ ] Staff assigned to review reports and verifications, with a response-time target
- [ ] Emergency numbers and crisis line checked for each launch country (`src/features/safety/emergency.ts`)
- [ ] Legal drafts in `docs/legal` reviewed by a lawyer and published at public URLs
- [ ] Web page for account-deletion requests (Google Play asks for one)
- [ ] Database on a plan with backups; one restore rehearsed (`docs/BACKUP.md`)
- [ ] `npm run audit:security` and every `npm run test:*` pass against production before users join (the tests create and delete `demo_` accounts)

## Product readiness

- [ ] Manual device pass in `docs/QA.md` (not yet run)
- [ ] Spanish, French, German and Arabic reviewed by native speakers
- [ ] Cafés confirmed, with coordinates and printed QR codes
- [ ] Real payments integrated, or the paid Season hidden
- [ ] Live video integrated, or wording changed: the group room is a practice room today
- [ ] Load test against a staging project (`load/README.md`)

## Stores

- [ ] Apple Developer and Google Play accounts; `npx eas init`; push credentials
- [ ] Listing and screenshots (`docs/store/listing.md`)
- [ ] App Privacy and Data safety forms (`docs/store/privacy.md`)
- [ ] User-generated content requirements (`docs/store/ugc.md`)
- [ ] Sign in with Apple configured if Google sign-in is offered on iOS
- [ ] TestFlight and Play internal testing before release
