# Tribeo progress (branch v2-social; old app: tag circlesync-final)

Done: 1 docs/rebrand · 2 database · 3 auth/onboarding · 4 discover · 5 friends/invites
Phase 6: server done (0013, 0014); app screens next.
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
