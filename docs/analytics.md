# Analytics and monitoring

Both are off until a key is set. With no key nothing is sent.

| Setting (`.env.local`) | Effect |
|---|---|
| `EXPO_PUBLIC_POSTHOG_KEY` | turns on PostHog |
| `EXPO_PUBLIC_POSTHOG_HOST` | optional, default `https://us.i.posthog.com` |
| `EXPO_PUBLIC_SENTRY_DSN` | turns on Sentry |

The user is identified by their account id. Events never carry message text, names, phone numbers or emails.

## Events

Server actions are mapped to events in `eventForRequest` (`src/lib/analytics.ts`); only successful requests count. Screen events use `useTrackOnce`.

| Event | Fires when | Properties |
|---|---|---|
| `signup_started` | email sign-up request succeeds | |
| `otp_verified` | SMS code accepted | |
| `selfie_submitted` | selfie sent for review | |
| `onboarding_step_completed` | a wizard step is saved | `step` |
| `onboarding_completed`, `pool_joined` | profile submitted | |
| `circle_invite_viewed` | Meet your Circle shown | |
| `circle_accepted` | invite accepted | |
| `prompt_viewed`, `reveal_viewed` | Today shows the question / others' answers | |
| `response_submitted` | answer shared | `kind` |
| `appreciation_sent`, `thread_message_sent` | | `kind` (messages) |
| `nudge_received` | a push arrives while the app is open | |
| `circle_paused`, `report_submitted` | | |
| `video_unlocked`, `video_joined` | | |
| `season_vote_cast`, `permanent_vote_cast` | | `yes` |
| `season_paywall_viewed`, `season_purchased` | | |
| `meetup_voted`, `meetup_checkin`, `meetup_reflection_submitted` | | |

## Funnels to create in PostHog

1. **Activation:** `signup_started` → `selfie_submitted` → `onboarding_completed` → `circle_accepted` → `response_submitted`
2. **Daily habit:** `prompt_viewed` → `response_submitted` → `reveal_viewed` → `appreciation_sent`
3. **Season:** `video_unlocked` → `season_vote_cast` → `season_paywall_viewed` → `season_purchased` → `meetup_checkin` → `permanent_vote_cast`

## Feature flags

`isFeatureEnabled('<flag>')` reads a PostHog flag and is `false` without a key. No feature currently depends on a flag.
