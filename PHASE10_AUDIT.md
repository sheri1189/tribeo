# Phase 10 audit — settings, themes, safety, Smart Social Planner

Branch `phase9-wip`. Spec: MASTER_PROJECT_PROMPT.md Sections 21, 22A, 22B and forms 6.25, 6.27.

| Item | Status | Files |
| --- | --- | --- |
| Appearance Light/Dark/System picker | complete | `app/(main)/settings.tsx`, `src/theme/mode.ts` |
| Language picker English/Urdu with RTL | complete | `src/components/LanguagePicker.tsx`, settings + menu |
| Privacy: profile/discovery/distance visibility, requests, follows, messages, last seen, online, read receipts, typing, contact discovery, blocked users | complete | migration `0031`, `settings.tsx`, `blocked.tsx` |
| Account: email, password, sessions, deactivate, delete | complete | `app/(main)/account.tsx` (Phase 3) |
| Data export (JSON share) | complete | `export_my_data` RPC, `settings.tsx` |
| Granular notification settings | complete | Phase 9, `notification-settings.tsx` |
| Smart Social Planner: personal plans (form 6.25), reminders, visibility Private/Friends | complete | migration `0031`, `app/(main)/planner.tsx` |
| Planner: saved events/Table Talks, confirmed meetups, friends attending | complete | `planner_home`, save buttons on event/Table Talk detail |
| Planner: friends' plans, history | complete | `planner_home`, `planner.tsx` |
| Planner: personalized suggestions by interests + availability | complete | `planner_home` scoring |
| Planner: weekly availability grid + visibility control | complete | `save_availability`, `AvailabilityGrid` |
| Safety: report user/content/unsafe event, block | complete | `report.tsx`, `blocked.tsx` (earlier phases) |
| Safety center: my reports with status, restrictions, verification status | complete | `safety_home`, `app/(main)/safety.tsx` |
| Appeals with optional screenshot | complete | `appeals` table, `submit_appeal`, `safety.tsx` |
| Support/feedback form 6.27 with category, screenshot, auto app version/device | complete | `submit_support`, `safety.tsx` |
| Verification badge honesty (not official ID verification) | complete | `safety.tsx` copy, English + Urdu |
| English + Urdu strings | complete | 108 new keys, parity tested |
| Tests | complete | `scripts/db/phase10.test.ts`, `src/features/settings/__tests__/model.test.ts` |
| Connected Google/Facebook/Instagram account management UI | partial | OAuth adapters exist (Phase 5); linking/unlinking UI needs founder OAuth apps |
| Email verification enforcement | partial | Supabase Auth setting, founder cloud configuration |
| Selfie/liveness provider | partial | Adapter only by design; needs a real provider account |
| Suspicious-activity detection jobs | partial | Moderation queue exists; rate-anomaly jobs need cloud scheduling |
