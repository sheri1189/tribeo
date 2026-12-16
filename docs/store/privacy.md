# App Privacy (Apple) and Data safety (Google) answers

Confirm against the build you ship. All data is encrypted in transit; users can export it and delete their account in the app. No data is sold or used for advertising or cross-app tracking.

| Data | Collected | Linked to user | Purpose | Optional |
|---|---|---|---|---|
| Email, phone number | yes | yes | account | one of the two |
| First name, date of birth, gender, pronouns, city, languages | yes | yes | age gate, matching | pronouns optional |
| Interests, personality and values answers, availability, café budget | yes | yes | matching | no |
| Selfie | yes | yes | verification, staff only | no |
| Profile photo, photo answers, voice notes | yes | yes | app features | yes |
| Messages, answers, notes, reflections | yes | yes | app features, safety review | yes |
| Trusted contacts (other people's names and numbers) | yes | yes | SOS | yes |
| Precise location | used once at café check-in, **not stored** | no | verify attendance | yes |
| Purchase history | yes | yes | entitlements | yes |
| Push token | yes | yes | notifications | yes |
| Product interactions (PostHog) | only if a key is configured | yes (account id) | analytics | |
| Crash data (Sentry) | only if a DSN is configured | declare as linked unless you turn user context off | app functionality | |

**Processors:** Supabase (hosting), Expo and Apple/Google (push), and, once enabled, Anthropic (photo screening, activity decks), LiveKit (video), PostHog, Sentry, RevenueCat, Stripe.

**Retention:** photo and voice files are removed 90 days after a Circle closes, unless saved to the Memory Book (`npm run media:purge -- --apply` must be run on a schedule). Deleting an account removes the profile and the files that person uploaded. Chat messages they sent stay in the Circle without their name, and safety reports are kept without the link to them. Say so in the privacy policy.
