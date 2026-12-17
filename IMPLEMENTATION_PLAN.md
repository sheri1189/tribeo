# Implementation plan (master prompt Section 30)

Each phase ends with: migrations applied to a clean local database, database tests, typecheck, lint, unit tests,
an updated `PROGRESS.md` and a `phase-N:` commit.

| Phase | Scope | Depends on external setup |
|---|---|---|
| 1 | Audit, documents, rebrand, design tokens, removal of the old product | none |
| 2 | Schema, RLS, storage policies, reference seeds, local database tooling | none |
| 3 | Email and Google auth, verification, reset, 7-step onboarding | Google OAuth client, email template |
| 4 | Profile editing, Discover deck, filters, recommender | none |
| 5 | Friends, follows, invitations, contact matching | domain for invite links, Meta app |
| 6 | Tribes, 1:1 and group chat | none |
| 7 | Events, seats, waiting list, referrals | none |
| 8 | Table Talk | none |
| 9 | Notifications, push, calls | FCM, APNs, TURN, development build |
| 10 | AI providers and Autopilot | Gemini / OpenRouter keys |
| 11 | Settings, privacy, safety, planner | none |
| 12 | Admin panel | none |
| 13 | QA, performance, accessibility | devices |
| 14 | Builds, landing page, production runbook execution | store accounts, approval |

WebRTC calls, remote push and native maps need a development build; Expo Go cannot run them.
