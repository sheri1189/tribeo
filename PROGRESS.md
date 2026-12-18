# Tribeo progress (branch v2-social; old app: tag circlesync-final)

Done: 1 docs/rebrand · 2 database · 3 auth/onboarding · 4 discover · 5 friends/invites
Done: 6 tribes and messaging · 7 events · 8 table talk
Phase 1 (Audit & Rebrand): verified core docs, created FOUNDER_TODO.md, removed legacy tab-icon/sms-otp leftovers, and aligned APP_NAME and schema/architecture docs.
Phase 2 (Database): added user_consents_log, missing indexes/check constraints, row-locking transaction hardening (0018), expanded US demo seed data, and updated DATABASE_SCHEMA.md.
Phase 8 (Table Talk): audited and completed form 6.21, chunked broadcast queue/worker, realtime & push queuing, lifecycle notifications, recipient/host actions, analytics dashboard, Urdu i18n, and US demo seed (tests/migrations not yet run).
Phases 6+ app/server code is written without running typecheck, lint or tests (testing comes later, see TESTING_CHECKLIST.md).
Cloud database: not touched; see PRODUCTION_MIGRATION_RUNBOOK.md.

## Founder TODO
- Google OAuth client, enable in Supabase
- Email template with {{ .Token }}, redirect tribeo://auth/callback
- Invitation web domain (EXPO_PUBLIC_INVITE_BASE_URL)
- Meta developer app
- FCM and APNs keys
- Gemini and OpenRouter keys
- TURN server
- Google Play and Apple developer accounts
- Lawyer review of legal pages
