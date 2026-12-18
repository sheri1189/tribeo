# Audit of Phases 1 to 8

Comprehensive audit against `MASTER_PROJECT_PROMPT.md`, `DECISIONS.md`, and `DATABASE_SCHEMA.md`.

---

## Phase 1 — Audit Documents and Rebrand

| Item | Status | Files checked |
|---|---|---|
| Core audit & architecture documents (`PROJECT_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`) exist and match the codebase | complete | `PROJECT_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `scripts/db/describe.ts` |
| Remove old product leftovers (`CircleSync`, `Circle`, `Season`, `Time Machine`, `tabCircle`/`tabToday`/`tabThread`/`tabJourney`/`tabMe`, `sms-otp`) | complete | `src/components/ui/Icon.tsx`, `src/components/ui/__tests__/icons.test.tsx`, `src/components/ui/OTPInput.tsx`, `src/components/ui/__tests__/forms.test.tsx`, `app/(main)/(tabs)/_layout.tsx`, `app/(main)/(tabs)/messages.tsx`, `app/(main)/chat/[id].tsx`, `app/(main)/profile/[id].tsx`, `app/(main)/tribes/[id].tsx` |
| Remove phone OTP and Apple login (only email+password and Google Sign-In remain) | complete | `app/(auth)/sign-in.tsx`, `app/(auth)/sign-up.tsx`, `app/(auth)/verify-email.tsx`, `src/features/auth/SocialButtons.tsx`, `src/features/auth/api.ts`, `app.config.js`, `package.json` |
| Remove "Midnight Rose" pink theme; enforce indigo light & dark color tokens (`src/theme/colors.ts` single source) | complete | `src/theme/colors.ts`, `src/theme/mode.ts`, `src/theme/__tests__/theme.test.ts` |
| Remove Pakistani examples (`Ayesha`, `Faisalabad`, `Gaddafi`, `Gulberg`, `Peoples Colony`, `PKR`) from forms/examples/UI | complete | `scripts/i18n/strings.tsv`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/db/demo.ts`, `app/`, `src/` |
| `APP_NAME` defined once and used everywhere | complete | `src/config/brand.json`, `src/lib/constants.ts`, `app.config.js`, `src/i18n/index.ts`, `supabase/functions/table-talk-broadcast/index.ts`, `package.json` |
| External credentials & manual setup documented | complete | `FOUNDER_TODO.md`, `.env.example` |

### Phase 1 Notes
- Replaced legacy CircleSync tab icon identifiers (`tabCircle`, `tabToday`, `tabThread`, `tabJourney`, `tabMe`) with `chat` across `Icon.tsx`, `icons.test.tsx`, and all messaging/profile/tribe screens.
- Changed `OTPInput.tsx` `autoComplete` from `"sms-otp"` to `"one-time-code"` (matching email verification codes) and updated `forms.test.tsx`.
- Updated `supabase/functions/table-talk-broadcast/index.ts` fallback title to read `APP_NAME` from environment instead of a hardcoded literal.
- Updated `SYSTEM_ARCHITECTURE.md` (added `supabase/functions/` and `app/invite`) and `DATABASE_SCHEMA.md` (added `table_talk_broadcast_jobs` and updated migration count to 17 files).
- Created `FOUNDER_TODO.md` to document all external keys and manual setup items.
- Note: `legacy/`, `backups/`, and historical git-tag notes in `DECISIONS.md` / `PROJECT_AUDIT.md` / `PRODUCTION_MIGRATION_RUNBOOK.md` intentionally preserve the archived `circlesync-final` reference per `DECISIONS.md` #2; `PK` remains in `supabase/seed.sql` only as part of the 30-country reference list alongside the US default.

