# Security review

Reviewed against the live database on 2026-12-16. Repeat before each release.

| Check | How | Result |
|---|---|---|
| RLS on every public table | `npm run audit:security` | pass |
| Privileged functions pin `search_path` | same | pass |
| Signed-out visitors can call or read nothing | same | pass |
| Signed-in users can call only allowlisted functions | same | pass after fix (below) |
| Nothing blocks account erasure | same, `npm run test:privacy` | pass after fix |
| Locked answers hidden until you answer; no role escalation | `npm run test:rls` | pass |
| Storage buckets private with size and type limits | `audit:security` output | pass |
| Secrets absent from tracked files | `npm run check:secrets`, pre-commit hook | pass |
| Rate limits | chat 30/min per Circle, reports 20/hour, appreciation 1 per person per day; sign-in and OTP by Supabase Auth | chat tested |

## Found and fixed in this review

1. **Internal functions were callable by any signed-in user**, including sending a notification with any text to anyone, dissolving or activating any Circle and posting system messages. Fixed in `0022_lock_down_functions.sql`.
2. **Account deletion failed** for anyone who had posted or been reported or appreciated: the live database was missing delete rules that the migration file declares. Fixed in `0020_delete_rules.sql`.
3. **Deletion left uploaded files in storage.** The app now removes them first.
4. **Date of birth and gender could be changed directly**, bypassing the age check and single-gender Circles. Fixed in `0022`.

The database had already been exposed to (1) while the project existed. Only test and demo accounts are known to have used it. Check `notifications`, `circle_messages` and `circles` for anything unexpected before reusing this project for production.

## Open risks

- No device attestation (App Attest / Play Integrity).
- Voice notes are not screened automatically; photos are not screened until `moderate-content` is deployed.
- Block relationships and role checks rely on SQL functions; review any new function for its own caller check.
- Live tables, columns and policies are not compared with the migration files (`db:drift` covers functions only), and two earlier differences were never explained. A fresh production project built from the migrations avoids inherited differences.
- No independent penetration test.
