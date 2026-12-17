# Decisions (Tribeo)

Older CircleSync decisions are in `legacy/DECISIONS.md`.

## 2026-12-17
1. **Stack:** Expo + Supabase (inspected; no other backend). Master-prompt server concepts map as in `SYSTEM_ARCHITECTURE.md`.
2. **Old product:** preserved at tag `circlesync-final` (`477b82f`, the last complete state). The unfinished auth and colour work that was uncommitted was committed separately after the tag.
3. **Local database:** embedded PostgreSQL 17 instead of `supabase db reset`, because Docker is not installed. The remote project is never touched.
4. **Languages:** English and Urdu (Section 21). This replaces the five languages the old app shipped.
5. **Muted text, light theme:** `#666B85` instead of the table's `#7A7F96`, which fails the 4.5:1 rule written beside it.
6. **Dark theme buttons:** filled buttons use a deeper indigo than `#8B7BFF` so white labels stay readable.
7. **Keyboard:** forms never move focus while you type or press the keyboard's done key (kept from a reported Android problem). Only a failed submit focuses and scrolls to the first invalid field (Section 5.2). The 6-digit code boxes are the other exception.
8. **Fonts:** Sora for headings, Inter for body.
9. **Sessions:** Supabase Auth sessions are the session list; no separate `user_sessions` or `connected_accounts` tables (they live in `auth`).
10. **Writes:** clients never insert, update or delete. Every write is a `security definer` function that validates and returns a stable error code with the field.
11. **Location:** exact coordinates are owner-only; a copy rounded to two decimals (about 1 km) is kept for distance ranking.
12. **Reports:** one `safety_reports` table covers user, message, event, Table Talk, tribe and post reports.
13. **Deletion:** data is erased 30 days after the request; reactivating before then cancels it.
14. **Photo order:** menu actions instead of drag and drop for now; they also work with a screen reader.
15. **Map pin:** deferred until a maps key and development build exist; nothing pretends to be a map.
16. **US sample data:** by the founder's instruction, examples, demo people and formats are US style (United States default, MM/DD/YYYY, 12-hour time, USD), overriding the examples in the master prompt. Other countries stay selectable.
17. **Units:** distances are stored in kilometres and shown in miles unless the user picks kilometres.
18. **Cloud:** nothing is run against the Supabase project until the whole build is complete.
