# TRIBEO — MASTER PROJECT PROMPT v2 — SOCIAL DISCOVERY & REAL-LIFE MEETUP PLATFORM

> **App name:** **Tribeo** (tagline: *Find your tribe. Meet in real life.*)
> **Version:** 2.0 | **Date:** 17 Dec 2026
> **Audience:** Claude Code (primary), founder, designers, future engineers.
> **Product one-liner:** *Discover People. Build Connections. Create Real Experiences.*
> **Change from v1:** Fully specified forms (fields, placeholders, validation, helper text), safe "fresh database reset" procedure, converting the existing "tables" project completely into this platform, stricter UI quality bar.

---

## 0. READ FIRST — WORKING AGREEMENTS

You are the lead engineer rebuilding the existing application in this repository end to end. These rules apply for the whole project.

1. **Inspect before you change.** Do not assume the stack. Detect it from the repo (framework, mobile tech, DB engine, auth, packages).
2. **Convert, don't bolt on.** The existing "tables" project is converted completely into this platform. Old screens, models, migrations, seeders, routes, controllers, tests and any logic tied to the old schema are removed or rewritten. Reuse only what is genuinely compatible (build config, signing config, assets, CI, deployment config, mobile project files).
3. **Build in the phase order in Section 30.** Finish a phase (all acceptance criteria) before the next. After each phase: run migrations, run tests, fix everything, update `PROGRESS.md`, commit with `phase-N: <summary>`.
4. **Never hardcode secrets.** Everything secret lives in `.env` / server environment. Only non-secret values may be exposed to the client. Maintain `.env.example` with every variable documented.
5. **Security first.** Authorization on the server for every action. Never trust client-side checks.
6. **Do not invent third-party capabilities.** If an integration needs keys, approval or paid infrastructure, build a working adapter and document setup. Never fake a successful integration.
7. **Do not add features not listed here.** Where ambiguous, choose the simplest option and record it in `DECISIONS.md`.
8. **Keep a running `PROGRESS.md`** (completed modules, pending modules, files changed, migrations, API endpoints, tests run, known limitations, credentials required, "Founder TODO" manual steps).
9. **Manual steps you cannot do** (create Google OAuth client, Meta app, FCM/APNs keys, Apple/Google developer accounts, TURN server, API keys): list them in `PROGRESS.md` under "Founder TODO" and continue building everything independent of them.
10. **Do not stop after writing documents.** Documents are step one; the app must actually be implemented, connected, migrated, tested and verified.

### 0.1 Definition of Done (per feature)
- Real backend data, real validation, real persistence (no static screens, no fake buttons).
- Authorization policy + automated tests for business logic.
- Loading, empty, error and offline states.
- Strings localized (no hardcoded UI text).
- No console errors/warnings; no N+1 queries.

---

## 0.2 BRANDING AND NAMING

- **App name:** Tribeo. Display name in stores: "Tribeo: Meet People Nearby".
- **Single source of truth:** define the name once (`APP_NAME = "Tribeo"` in the config/constants file and in the env as `APP_NAME`). Every screen, email, push notification, invitation page, landing page, legal page and store listing must read from it, so renaming later is a one-line change.
- **Feature names stay as-is:** Tribes (groups), Table Talk (spontaneous meetups), Events, Autopilot.
- **Identifiers:** package/bundle ID `app.tribeo.mobile` (adjust to the domain the founder owns), deep link scheme `tribeo://`, invitation URLs `https://<domain>/invite/{token}`.
- **Brand voice:** warm, friendly, confident; never pushy ("Find your tribe", "Table's open — join in").
- **App icon / splash:** simple mark combining a circle (group) and a table/pin shape in the primary indigo, on a clean background; provide adaptive Android icon and iOS icon set; splash shows the mark and the name.
- Replace every occurrence of the old project's name in code, config, docs, mobile manifests and store metadata.

---

## 1. PRODUCT OVERVIEW

A modern social networking and real-life meetup platform. People discover compatible others nearby, connect (friends/follows), form Tribes (groups), chat and call, create Events with seat management, broadcast spontaneous **Table Talk** meetups, and let an **AI Autopilot** answer chats when they are busy.

**Core principles**
1. Real-life meetups are the goal; online is the bridge.
2. Privacy by default (approximate location only; sensitive data never public).
3. Safety by design (verification, reports, blocks, moderation).
4. Core features must work with zero AI; AI only enhances.
5. Premium, consistent, polished design.

---

## 2. STEP ONE — INSPECT THE EXISTING PROJECT

Before modifying anything:

1. Map the repository and folder structure.
2. Identify frontend, backend, mobile technology and build system.
3. List all DB tables, migrations, models, relationships, APIs, auth system, packages.
4. List existing screens and reusable components.
5. Inspect Android/iOS project and build files, signing config, push config.
6. Identify env variables, integrations and deployment config.
7. Decide what is reusable and what is replaced.

Create and then **continue working** (do not stop here):
- `PROJECT_AUDIT.md`
- `SYSTEM_ARCHITECTURE.md`
- `DATABASE_SCHEMA.md`
- `IMPLEMENTATION_PLAN.md`

---

## 3. DATABASE — FRESH REBUILD AND OLD DATABASE REMOVAL

I explicitly want the old database design **deleted and rebuilt from scratch**.

### 3.1 Required outcome
- Completely new, normalized schema (Section 24 lists the logical entities).
- All old tables, columns, relationships, old migrations and old seeders removed.
- Fresh migration files and fresh seeders only.
- Foreign keys, indexes, unique constraints, check constraints, cascade rules.
- All modules use only the new schema; obsolete DB-dependent code deleted.

### 3.2 Safe reset procedure (follow exactly, in this order)
1. **Detect the active environment** (read `.env`, DB host/name). Print it and confirm it is local/development/staging.
2. **Take a backup first** (full dump with timestamp into `backups/`, e.g. `backups/db_YYYYMMDD_HHMM.sql`). Verify the file is non-empty. Also back up the `uploads/` / storage folder list (do not delete uploads).
3. **Remove old migrations/seeders/models** that belong to the old schema (archive them to `legacy/` in git history; do not leave them active).
4. **Reset the dev/staging database** using the framework's fresh-migrate command (for example `migrate:fresh --seed` in Laravel, or the equivalent). Run it ONLY on the confirmed development/staging database.
5. **Production:** never drop, truncate or reset automatically. Produce `PRODUCTION_MIGRATION_RUNBOOK.md` (backup, maintenance mode, migration order, rollback) and stop for my explicit approval before any destructive production step.
6. Do not delete source files, assets, mobile configs, signing configs, or existing user uploads without a clear reason.

---

## 4. DESIGN SYSTEM AND UI/UX

Premium, modern social experience. Not a generic admin template.

### 4.1 Color tokens (light + dark themes)
| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `primary` | `#5B3DF5` (Indigo/Violet) | `#8B7BFF` | Buttons, links, active nav, focus |
| `primaryPressed` | `#4A2FD4` | `#7566F0` | Pressed |
| `secondary` | `#5AA9FF` (Soft Blue) | `#7DBBFF` | Secondary accents, info |
| `accent` | `#14B8A6` (Fresh Teal) | `#2DD4BF` | Highlights, badges, verified |
| `bg` | `#FFFFFF` | `#0E0F14` | App background |
| `bgSoft` | `#F5F6FA` | `#151722` | Sections |
| `surface` | `#FFFFFF` | `#1B1E2B` | Cards |
| `surfaceRaised` | `#F0F1F7` | `#242838` | Inputs, sheets |
| `border` | `#E3E5EF` | `#2E3347` | Dividers, input outline |
| `textPrimary` | `#12131A` | `#F4F5FA` | Main text |
| `textSecondary` | `#4B4F63` | `#B9BDD0` | Supporting text |
| `textMuted` | `#7A7F96` | `#8B90A8` | Helper text (>=4.5:1 contrast) |
| `placeholder` | `#9A9FB5` | `#6F748C` | Input placeholders |
| `success` | `#16A34A` | `#34D399` | Valid, joined |
| `warning` | `#F59E0B` | `#FBBF24` | Gentle warnings |
| `danger` | `#E5484D` | `#F87178` | Errors, destructive |

Rules: no excessive gradients (one subtle brand gradient allowed for primary CTA only), few colors, no distracting animations. Define all tokens in one theme file; no hardcoded colors elsewhere.

### 4.2 Typography, spacing, radius, motion
- Font: **Inter** (body) + **Plus Jakarta Sans** or **Sora** (headings). Scale: display 32/40, h1 26/34, h2 20/28, h3 17/24, body 16/24, small 14/20, caption 12/16. Respect system font scaling (cap 1.3x).
- 4pt grid; screen padding 20; section gap 24. Radius: card 20, sheet 28, button 14, input 14, chip 999.
- Motion: 200-250ms transitions, spring for card swipes, skeleton shimmer, honor Reduce Motion. Haptics: light on selection, medium on success, warning on error.

### 4.3 Reusable component library
`Icon` wrapper, `Button` (primary/secondary/ghost/danger/icon; lg/md/sm; loading+disabled), `FormField`, `TextField`, `PasswordInput`, `TextArea`, `SelectField`, `MultiSelectChips`, `SearchField`, `DatePickerField`, `Slider`/`RangeSlider`, `Switch`, `Checkbox`, `RadioGroup`, `SegmentedControl`, `ImagePicker`/`PhotoGrid`, `Avatar`, `ProfileCard`, `SwipeDeck`, `EventCard`, `TableTalkCard`, `TribeCard`, `ChatBubble`, `MessageComposer`, `NotificationItem`, `BottomSheet`, `Dialog`, `Toast`, `Banner`, `EmptyState`, `Skeleton`, `Badge`, `ProgressStepper`, `MapPicker`, `Timeline`. Create a hidden `/dev/ui-kit` screen showing every component in every state.

### 4.4 Global UI quality bar (mandatory)
- Every screen has loading (skeleton), empty, error, offline states.
- Pull-to-refresh on lists; pagination/infinite scroll.
- Toasts for success/error (no system alerts for product flows).
- Confirmation bottom sheets for destructive actions.
- Icons via a single wrapper; every icon-only button has an accessibility label and a 44x44 touch target.
- Light, Dark and System themes; RTL-ready layout.
- Safe areas, keyboard handling (inputs never covered, tap outside dismisses, return-key chain).

---

## 5. FORM STANDARD (APPLIES TO EVERY FORM IN THE APP)

Every form must be **fully furnished** and rendered through `FormField`.

### 5.1 Anatomy
1. **Label above** the field (14px, 600). Never use placeholder as the label.
2. **Leading icon** inside the field (muted, turns `primary` on focus).
3. **Realistic placeholder** showing an example value (never "Enter text here").
4. **Helper text** below when useful; **error text** replaces helper in `danger` with an alert icon, border turns `danger`.
5. **Trailing action** where relevant: show/hide eye, clear (X), spinner, success check, character counter.
6. **States:** default, focused, filled, error, success, disabled, read-only.
7. Height 56, radius 14, horizontal padding 16, background `surfaceRaised`.
8. Required fields marked with `*`; optional fields labeled "(optional)".

### 5.2 Behavior
- Validation on blur first, then on change after the first error; on submit failure scroll to and focus the first invalid field.
- Correct `keyboardType`, `autoComplete`, `textContentType`, `autoCapitalize`, `autoCorrect` per field.
- Submit button shows spinner and disables to prevent double submit.
- Never clear typed values after a failure. Autosave multi-step progress and resume where the user left off.
- Server re-validates everything and returns field-level errors mapped to inputs.
- Password fields always have an **Eye / EyeOff** toggle (accessibility label "Show password"/"Hide password"), keep focus and cursor on toggle, never log passwords.
- Photo uploads: preview, replace, remove, compress (max 1600px), progress bar, retry.
- Character counters on bio/message/description fields; counter turns warning at 90% and danger at the limit.

---

## 6. FORM SPECIFICATIONS (ALL FORMS, WITH PLACEHOLDERS)

Notation: **Req** = required. All text values are trimmed server-side.

### 6.1 Sign up (email)
| Field | Label | Placeholder | Type / Rules | Helper / Error copy |
|-------|-------|-------------|--------------|---------------------|
| Email* | Email address | `name@example.com` | email, max 254, lowercase | Error: "Enter a valid email address." / "This email is already registered. Log in instead?" |
| Password* | Password | `At least 8 characters` | 8-72 chars, >=1 letter, >=1 number | Live checklist + 4-segment strength meter |
| Confirm password* | Confirm password | `Re-enter your password` | must match | "Passwords don't match." |
| Consents* | Terms, Privacy Policy, Community Guidelines | checkboxes (3, each required, tappable links) | store consent timestamps | "You must accept to continue." |
Buttons: "Create account", "Continue with Google". Link: "Already have an account? Log in". **No Apple, no phone, no OTP anywhere.**

### 6.2 Log in
| Field | Label | Placeholder | Rules |
|-------|-------|-------------|-------|
| Email* | Email address | `name@example.com` | email |
| Password* | Password | `Your password` | eye toggle |
Links: "Forgot password?", "New here? Create account". Error: "Incorrect email or password." (never reveal which). Buttons: "Log in", "Continue with Google".

### 6.3 Email verification
6-digit code or magic link. Screen: "Check your inbox", masked email, "Resend email" with 30s countdown, "Change email" link, success state.

### 6.4 Forgot / reset password
1. Email field (`name@example.com`) -> "Send reset link" -> confirmation screen.
2. New password + Confirm password (with checklist, strength meter, eye toggles) -> success toast -> login.

### 6.5 Onboarding Step 1 — Basic information
| Field | Label | Placeholder | Rules / Helper |
|-------|-------|-------------|----------------|
| First name* | First name | `e.g. Ayesha` | 2-30, letters/spaces/hyphens/apostrophes, non-Latin allowed. "This is what people will see." |
| Last name* | Last name | `e.g. Khan` | 1-30 |
| Username* | Username | `e.g. ayesha.k` | 3-20, a-z 0-9 . _ ; unique; live availability check (spinner -> check/x). "Letters, numbers, dots and underscores." |
| Date of birth* | Date of birth | `DD / MM / YYYY` | native picker; **18+**; "Only your age may be shown, never your birthday." |
| Gender* | Gender | `Select gender` | Man / Woman / Non-binary / Prefer not to say; "Used only for discovery preferences." |
| Pronouns (optional) | Pronouns | `e.g. she/her` | max 20 |
| Short bio (optional) | About you | `Coffee lover, weekend hiker, always up for a good chat…` | max 280, counter; "Tell people what you enjoy." |
| Occupation (optional) | What do you do? | `e.g. Software developer` | max 60 |
| Education (optional) | Education | `e.g. BS Computer Science` | max 80 |
| Relationship status (optional) | Status | `Select` | Single / In a relationship / Married / Prefer not to say; visibility toggle |
| Hometown (optional) | Hometown | `e.g. Faisalabad` | max 60 |

### 6.6 Onboarding Step 2 — Photos and selfies
- **Profile photos:** minimum 2 required, up to 6; grid with "Add photo" tiles, drag to reorder, tap to set main photo, replace, remove. JPG/PNG/WebP, max 8 MB each, compress to 1600px + thumbnails. Helper: "Add at least 2 clear photos of your face."
- **Private verification selfie** (optional now, required to earn the Verified badge): camera frame guide, lighting tips, retake/submit. Helper: "Never shown to anyone. Used only to verify you." Clearly separated from public photos.
- Errors: "That file type isn't supported." / "Photo is too large (max 8 MB)." / upload retry.

### 6.7 Onboarding Step 3 — Location
| Field | Label | Placeholder | Rules / Helper |
|-------|-------|-------------|----------------|
| Country* | Country | `Search your country` | searchable sheet |
| City* | City | `Search your city` | depends on country |
| Area / neighborhood (optional) | Area | `e.g. Peoples Colony` | used for approximate matching |
| Address (private, optional) | Home address | `Street, building, area` | max 200; "Private. Never shown to anyone." |
| Use my current location | button | — | permission flow; deny state shows manual option |
| Pick on map | map picker | — | drag pin; stored fuzzed |
| Discovery distance* | Preferred distance | slider 1–100 km (default 25) | "People within this distance." |
Privacy: store exact coordinates privately; publish only city + rounded distance (e.g. "about 3 km away").

### 6.8 Onboarding Step 4 — Hobbies and interests
- Search field `Search interests, e.g. hiking`; category tabs (Technology, Programming, Sports, Football, Cricket, Travelling, Photography, Music, Movies, Gaming, Reading, Fitness, Food, Business, Entrepreneurship, Art, Nature, Coffee, Social Activities, plus more).
- Multi-select chips with check mark, counter "7 of 20 selected", **min 3, max 20**.
- "Add your own" chip: label `Something you're weirdly into`, placeholder `e.g. restoring vintage cameras`, max 40.

### 6.9 Onboarding Step 5 — Lifestyle and activities
| Field | Label | Options / Placeholder |
|-------|-------|----------------------|
| Preferred activities | What do you like doing? | chips (hiking, board games, cooking, football, study sessions, road trips…) |
| Indoor vs outdoor | Where do you prefer? | segmented: Indoor / Outdoor / Both |
| Weekend activities | Typical weekend | chips + free text `e.g. Gym in the morning, friends in the evening` |
| Meetup types | Preferred meetups | Coffee, Lunch, Dinner, Study, Sports, Networking, Casual |
| Availability | When are you free? | day x (morning/afternoon/evening/night) grid |
| Professional interests | Work interests | chips + free text `e.g. Startups, AI, design` |
| Languages* | Languages you speak | multi-select + proficiency (Native/Fluent/Conversational) |
| Social energy | Your vibe | slider: Quiet <-> Lively |
| Smoking / drinking (optional) | Lifestyle | selects with "Prefer not to say" |

### 6.10 Onboarding Step 6 — Social preferences and privacy
| Field | Label | Options |
|-------|-------|---------|
| Age range* | Preferred age range | range slider 18–65 (default 21–40) |
| Preferred distance* | Distance | slider |
| Gender preference | Show me | Everyone / Men / Women / Non-binary |
| Preferred interests | Prioritize people into | chips |
| Who can send requests | Connection requests | Everyone / Friends of friends / Nobody |
| Discovery visibility | Show me in Discover | toggle (default on) |
| Location visibility | Show my distance | Everyone / Friends / Hidden |
| Profile visibility | Who can see my profile | Everyone / Friends / Tribe members |
| Who can message me | Messages | Everyone / Friends / Nobody |
| Who can follow me | Followers | Everyone / Approval required / Nobody |
| Activity status | Show online / last seen | toggles |
Defaults are privacy-friendly; sensitive data is not public by default.

### 6.11 Onboarding Step 7 — Final review
Profile preview exactly as others see it; each section has an "Edit" button returning to that step. "Finish" is enabled only when all required data and the 2 required photos are present. Optional steps are skippable. After finishing -> Discover.

### 6.12 Edit profile / settings forms
Same fields as onboarding, individually editable (name, username, bio, photos, location, interests, activities, languages, preferences).

### 6.13 Change password / email / delete account
- **Change password:** Current password, New password, Confirm new password (all with eye toggles, checklist, strength meter).
- **Change email:** New email `name@example.com` + current password -> verification email.
- **Deactivate account:** reason select + optional note -> confirm sheet.
- **Delete account:** type `DELETE` to confirm + password; explain data erasure timeline.

### 6.14 Discovery filter form
Age range slider, Distance slider, Country, City, Gender, Interests (chips), Hobbies, Languages, Activities, Availability, Verified only (switch), Recently active (switch: 24h/7d). Buttons: "Apply filters", "Clear all", "Save as default".

### 6.15 Friend request form (sheet)
Message (optional) `Say hi — e.g. We both love hiking!`, counter 200. Buttons: "Send request", "Cancel".

### 6.16 Invitation form (external invite)
| Field | Label | Placeholder |
|-------|-------|-------------|
| Channel | Invite via | WhatsApp / SMS / Email / Copy link / Share sheet |
| Recipient name (optional) | Their name | `e.g. Sara` |
| Recipient email/phone (when needed) | Email or phone | `name@example.com` / `300 1234567` |
| Message | Personal message | `Hey! Join me on the app, I think you'd love it.` (max 200, prefilled, editable) |
Result: secure expirable link + share action; show invite status afterwards.

### 6.17 Tribe create/edit form
| Field | Label | Placeholder | Rules |
|-------|-------|-------------|-------|
| Picture (optional) | Tribe picture | upload tile | crop square |
| Name* | Tribe name | `e.g. Faisalabad Hikers` | 3-40 |
| Description (optional) | About this Tribe | `What is this Tribe about?` | max 500 |
| Privacy* | Privacy | Public / Private (invite only) | |
| Category (optional) | Category | select | |
| Rules (optional) | Tribe rules | `e.g. Be kind. No spam.` | max 800 |
| Members | Add friends | multi-select friend picker | invited, join only after acceptance |
| Join approval | Require admin approval | switch | |
| Who can post/invite | Permissions | select | |

### 6.18 Group chat create form
Group name* `e.g. Weekend plans`, picture, members picker (min 2), description optional.

### 6.19 Event create/edit form
| Field | Label | Placeholder | Rules |
|-------|-------|-------------|-------|
| Cover image | Cover image | upload | 16:9 crop |
| Title* | Event title | `e.g. Saturday Cricket Match` | 3-80 |
| Category* | Category | Coffee Meetup, Dinner, Sports, Football, Cricket, Gaming, Hiking, Travelling, Networking, Study Meetup, Social Gathering | |
| Description* | Description | `What should people expect?` | max 1000 |
| Date* | Date | `DD / MM / YYYY` | not in past |
| Start time* | Starts at | `06:00 PM` | |
| End time* | Ends at | `08:00 PM` | after start |
| Expiration (optional) | Registration closes | date+time | defaults to start |
| Venue name* | Venue | `e.g. Gaddafi Stadium Ground 2` | |
| Location* | Address / map pin | `Search a place or drop a pin` | map picker, coordinates |
| Total seats* | Available seats | `e.g. 10` | 1-500 |
| Waiting list | Enable waiting list | switch | |
| Visibility* | Who can see | Public / Friends / Tribes only / Invite only | |
| Share with | Share now | friends, Tribes, communities picker | |
| Cost (optional) | Estimated cost per person | `e.g. 500` + currency | |
| Instructions (optional) | Additional instructions | `e.g. Bring your own water bottle.` | max 500 |
| Allow Bring-a-Friend | switch | | |
| Save as draft / Publish | buttons | | |

### 6.20 Event actions
- **Cancel attendance:** reason* select (Schedule conflict / Emergency / Not feeling well / Other) + note (required when Other) `Tell the host why you can't make it`.
- **Invite a Friend (referral):** friend picker*, message* `Why would they enjoy this?` (max 200); seat check shown live.
- **Referral decision (creator):** Accept / Decline + optional note.
- **Cancel event (creator):** reason* + notify attendees.

### 6.21 Table Talk create form (fast, 1-screen)
| Field | Label | Placeholder | Rules |
|-------|-------|-------------|-------|
| Category* | What's the plan? | Coffee, Lunch, Dinner, Study, Networking, Casual meetup (chips) | |
| Venue name* | Where? | `e.g. Coffee Beans, Gulberg` | |
| Location* | Pin location | `Search or drop a pin` | map; use current location shortcut |
| Start time* | From | `05:00 PM` | default now+15 min |
| End time* | Until | `06:00 PM` | |
| Expires at | Auto-end | defaults to end time | |
| Message* | Say something | `I'll be at the corner table — come say hi!` | max 160 |
| Audience* | Who should see this | All eligible / Nearby (radius) / Friends / Selected Tribes / Selected communities / Selected interests | multi-choice with preview of estimated reach |
| Capacity (optional) | Max people | `e.g. 4` | |
| Approval | Approve joiners manually | switch | |
Button: "Broadcast now". After publish: live status, remaining time, "End now" button.

### 6.22 Report / block forms
- **Report:** Reason* (Fake profile, Harassment, Inappropriate content, Spam, Unsafe event, Underage, Other), Details `Tell us what happened (optional)` (max 1000), optional screenshot, "Also block this person" switch. Helper: "Our team reviews every report."
- **Appeal:** message* `Explain why you think this was a mistake`, optional attachment.

### 6.23 AI Autopilot settings form
Enable switch*, Busy status select (Busy / In a meeting / Driving / Sleeping / Custom), Personal auto-reply message `e.g. I'm busy right now, I'll reply as soon as I'm free.` (max 200), Active schedule (days + time range), Response language select, Tone (Friendly / Professional / Casual / Short & direct), 1:1 chats switch, Group chats switch, per-conversation overrides, daily reply limit (default 20), cooldown (default 30 min). Disclosure banner: "Automated replies may be sent on your behalf."

### 6.24 Notification settings form
Per-category toggles (friend requests, followers, messages, group messages, Tribe, events, referrals, Table Talk, system), push/in-app/email per category, sound on/off + sound picker, quiet hours (from/to), mute conversations/Tribes list.

### 6.25 Smart Social Planner forms
- **Personal plan:** Title* `e.g. Gym then coffee`, date/time, place optional, notes, reminder (none/15 min/1 h/1 day), visibility (Private / Friends).
- **Availability:** weekly grid.

### 6.26 Contact / social import consent forms
Explicit consent screen per source (phone contacts, Facebook, Instagram) explaining exactly what is read and why; "Allow" and "Not now". Show honest limitation message when an API cannot provide the audience.

### 6.27 Support / feedback form
Category select, Message* `Describe the problem or idea`, optional screenshot, auto-attached app version/device.

### 6.28 Admin forms
Ban/restrict user (reason*, duration, note), resolve report (action*, resolution note*), verification review (approve/reject + reason), system settings, announcement composer (title, body, audience).

---

## 7. AUTHENTICATION SYSTEM

**Supported:** email+password registration/login, Google Sign-In.
**Removed completely (no UI, no code, no routes, no config):** Apple login, phone login, phone OTP.

Functionality: email verification, forgot/reset password, secure sessions (short-lived access + rotating refresh or framework-native secure sessions), logout, logout from all devices, session/device management list, account deactivation, account deletion, rate limiting and lockout on repeated failures, clear auth errors. Google OAuth secrets stay on the server; client only uses non-secret IDs. Store tokens in secure storage (Keychain/Keystore).

---

## 8. MULTI-STEP ONBOARDING

Seven steps (6.5 to 6.11) with a progress indicator, back/next, jump-to-completed-step, autosave and resume. Required info and the 2 required photos must be complete before onboarding is marked complete. Optional steps are skippable. After completion go straight to **Discover**.

---

## 9. MAIN NAVIGATION

Bottom tabs: **Discover, Friends, Table Talk, Events, Messages.** Profile, Tribes, Notifications, Planner, Settings are reached from the profile menu and header icons. First screen after onboarding is Discover. Show unread badges on Messages, Friends (requests) and a bell icon with count.

---

## 10. DISCOVER

Swipeable profile-card deck with premium transitions.
- Swipe left = skip; swipe right = save/show interest (**never** auto-sends a friend request); separate "Send Friend Request" button; tap card for full profile; undo last skip; no duplicate recommendations; infinite loading; loading/empty states.
- Card: main photo (carousel), name, age (if permitted), city, approximate distance, short bio, shared interests, common activities, mutual friends, verified badge.
- Sections: Recommended For You, People Nearby, Similar Interests, Mutual Connections, New Members, Active People, Community Members.
- Filters per 6.14, saved as defaults.
- **Rule-based recommender** (weights configurable in config): shared interests 30, proximity 20, mutual friends 15, similar activities 10, profile completeness 5, stated preferences 15, recent activity 5. Learn from interactions (`recommendation_interactions`: shown, skipped, saved, requested) and feedback ("Not interested" reason).
- Exclude: blocked (both ways), existing friends, pending requests, discovery-opted-out, deactivated/banned users, already-skipped within cooldown.

---

## 11. EXISTING SOCIAL AUDIENCE AND INVITATIONS

**A. Existing audience:** Facebook and Instagram via official OAuth only; phone contacts with explicit permission (hash phone numbers/emails, match against registered users, never store raw address book unless required, allow disconnect + delete imported data). Respect Meta limits: only eligible app users returned by the API; Instagram follower/following lists are not assumed accessible; never scrape or collect passwords; never fabricate imported friends; show clear limitation messages and alternatives.
**B. Suggested audience:** hobbies, interests, location, mutual friends, communities, activities, compatibility.
**C. External invitations:** WhatsApp, SMS, email, copy link, native share sheet.

**Invitation workflow:** generate unique secure token -> URL `/invite/{token}` (expirable, rate-limited, abuse-protected) -> personalized landing page (sender's permitted public info, personal message, Android/iOS links) -> verified app links + deferred deep linking via a supported solution (Branch, Firebase Dynamic Links alternative, or Play Install Referrer + Universal Links/App Links; document the choice) -> attribution preserved through install and registration -> after registration show the original invitation -> recipient accepts or declines. Track events in `invitation_events`.

---

## 12. FRIENDS AND FOLLOWS (SEPARATE RELATIONSHIPS)

**Friendship:** send (with optional message), accept, decline, cancel, remove, mutual friends, list, block/unblock, report; incoming/outgoing request sections; real-time notification. Accept runs in one DB transaction creating the friendship row (ordered pair, unique) and closing the request.
**Follow:** follow/unfollow, followers/following lists, approval-required mode, follow privacy settings.

---

## 13. TRIBES

Private or public groups. Create/edit (6.17), picture, description, rules, privacy, invite friends (member only after accepting the invitation), group chat, member list, roles (owner, admin, moderator, member) with permission matrix, add/remove members, leave, delete (owner), settings, mute notifications, share events and Table Talk invitations, media sharing, group notifications. Role-based permissions enforced by policies.

---

## 14. MESSAGING

**1:1:** text, image, video, voice messages, files, emoji, replies, reactions, edit, delete (for me / for everyone within a time window), read receipts, delivered status, typing indicator, online/last seen, search, mute, block/report, unread counts.
**Group:** create, name/picture, member management, admin roles, media, replies, reactions, mentions, settings, member notifications.
**Privacy:** last seen, online status, read receipts, typing indicators, who can message, who can add to groups. Server-side authorization on every conversation and message action; real-time delivery via WebSockets; message pagination (never load full history).

---

## 15. EVENTS

Create (6.19), share with friends/Tribes/communities, RSVP (join, decline, cancel with required reason), attendees list, updates.
- **Seats:** join decrements available seats and increments confirmed; cancel restores one seat; all inside transactions with row locking; unique (event,user); no overbooking; optional waiting list with automatic promotion when a seat frees.
- **Referral / Bring a Friend:** B (confirmed attendee) invites C with a message -> seat availability checked -> referral request to creator -> creator accepts/declines -> if accepted, C receives invitation -> C accepts/declines -> seat reserved **only when C confirms**. Creator approval alone never counts as a confirmed seat. Concurrency-safe.
- **Details screen:** info, map, creator, confirmed attendees, pending invitations, available seats, cancellations with reasons (creator view), status, expiration.
- **Lifecycle:** Draft, Active, Full, Completed, Cancelled, Expired; scheduler auto-expires/completes.

---

## 16. TABLE TALK (SIGNATURE FEATURE — NOT A NORMAL EVENT)

Fast, spontaneous broadcast for real-life meetups (form 6.21).
- Audience targeting service: global eligible, geographic (radius), interest-based, Tribe, friends, custom. De-duplicate recipients across audiences. Respect opt-outs and blocks.
- Publish flow: save -> queue job -> real-time broadcast -> push to eligible recipients -> appears in Table Talk feed + dashboard. Large broadcasts run via queue workers in chunks, never inside the request.
- Recipient actions: view details, express interest, join, decline/hide, directions, contact creator (if permitted). Capacity and optional approval managed with transactions.
- Ends automatically at end/expiry time (scheduler) or manually by creator; statuses Active, Ended, Expired, Cancelled; stops notifications; notifies joined/interested users; history preserved.
- **Dashboard:** total, active, completed, expired broadcasts, people reached, views, interests, confirmed participants, engagement. Aggregated only; no private user info.

---

## 17. NOTIFICATIONS

Real-time in-app (Laravel Reverb / Pusher-compatible WebSockets, chosen from the detected stack; prefer self-hosted Reverb or equivalent first) + push (FCM for Android, APNs for iOS) + history, unread counts, mark read/all, delete, preferences, categories, sound settings, mute conversations/Tribes, quiet hours. Types: friend request received/accepted, new follower, new message, group message, Tribe invitation/activity, event invitation/accepted/cancellation, referral request/approval, Table Talk broadcast/joined/ended, system announcements. Delivery logs, retries, de-duplication.

---

## 18. VOICE AND VIDEO CALLS

1:1 and group voice/video: incoming call screen, accept/reject, end, mute, camera toggle/switch, speaker, duration, missed calls, call history. Real implementation with WebRTC (or a compatible SDK for the detected mobile stack): signaling over the real-time channel, permission handling, reconnection, call state machine, secure sessions. Plan STUN/TURN (evaluate coturn self-hosted first) and document that reliable production TURN and large group calls may have hosting cost. Push-wake incoming calls (CallKit / Android full-screen intent).

---

## 19. AI AUTOPILOT (SMART AUTO-REPLY)

Settings in Profile Settings (form 6.23). Works only in 1:1 and group chats; never for friend requests, event invitations, Table Talk broadcasts or system notifications. Understands context, short natural replies, avoids impersonation in sensitive situations, no duplicate replies, never replies to its own messages, loop prevention, respects muted chats and preferences, per-conversation cooldown, daily limit, safe fallback (the user's static auto-reply message) when AI is unavailable. Replies are clearly labeled as automated. Never message external people without explicit enablement.

---

## 20. AI INTEGRATION (FREE-TIER FIRST)

Provider-independent layer: `AIProviderInterface` -> `GeminiProvider`, `OpenRouterProvider`, `RuleBasedProvider`. Provider order and model names come from environment config (no hardcoded models). Use cases: suggested profiles, interest recommendations, bio assistance, activity recommendations, auto-replies, conversation summaries, event descriptions, social suggestions, interest categorization.
Requirements: respect free quotas, caching, rate limiting, background processing for non-urgent tasks, usage tracking (`ai_usage_logs`), retries with exponential backoff, provider fallback, JSON validation with repair/fallback, never crash on provider failure. Do not send private chats, exact locations, selfies, passwords or unnecessary personal data to third parties (redact PII). Core features never depend on AI.

---

## 21. SETTINGS

Profile (name, username, bio, photos, location, interests, hobbies, activities, languages, preferences). Privacy (profile/discovery/location visibility, requests, follows, messages, last seen, online, read receipts, blocked users, contact discovery). Account (email, password, connected Google/Facebook/Instagram, active sessions, deactivate, delete, data export). Appearance (Light/Dark/System). Language (i18n-ready: translation files, language picker, RTL-ready; ship English + Urdu). Notifications (granular).

---

## 22. ADDITIONAL FEATURES

**A. Trust, Verification and Safety:** email verification, profile verification badge (never claim official ID verification without a real provider), optional selfie/liveness integration adapter, report user/content/unsafe event, block, moderation queue, suspicious-activity detection (rate anomalies, mass requests, copy-paste spam), account restrictions, appeals, privacy controls. Selfies are private, admin-review only.
**B. Smart Social Planner:** save events/Table Talks, personal plans, upcoming activities, reminders, confirmed meetups, "friends attending", history, personalized suggestions by interests + availability, visibility control for friends.

---

## 23. ADMIN PANEL

Role-based (super admin, admin, moderator, support). Modules: Dashboard, Users, Verification, Friendships, Reports, Tribes, Communities, Events, Table Talk, message moderation metadata (no private message content by default; access only on reported content, audited), Notifications, AI usage, System settings, Analytics, Audit logs. Dashboard stats: total/active/new users, verified profiles, friendships, pending requests, active Tribes, active/total events, active Table Talks, daily engagement, reports awaiting review, AI usage.

---

## 24. DATABASE ARCHITECTURE (LOGICAL ENTITIES)

Design after inspecting the stack; normalize; no redundant tables; foreign keys, indexes, uniqueness, soft deletes where appropriate; transactions for important operations.

- **Auth/users:** users, user_profiles, user_photos, user_verifications, user_preferences, user_locations, interests, user_interests, user_activities, user_languages, connected_accounts, user_sessions
- **Discovery/social:** social_accounts, imported_contacts, social_import_logs, user_recommendations, recommendation_interactions, user_follows, friend_requests, friendships, blocked_users, user_reports, invitations, invitation_events
- **Tribes/communities:** tribes, tribe_members, tribe_invitations, tribe_roles, communities, community_members, community_posts
- **Messaging/calls:** conversations, conversation_members, messages, message_attachments, message_reactions, message_reads, message_reports, call_sessions, call_participants
- **Events:** events, event_invitations, event_attendees, event_cancellations, event_referrals, event_referral_responses, event_waitlist
- **Table Talk:** table_talks, table_talk_audiences, table_talk_participants, table_talk_interactions, table_talk_analytics
- **Notifications:** notifications, notification_preferences, notification_devices, notification_delivery_logs
- **AI:** ai_settings, ai_usage_logs, ai_conversation_settings, ai_autoreply_logs
- **Planner/safety:** saved_activities, personal_plans, activity_reminders, safety_reports, moderation_actions, audit_logs
- **Extras:** consents (terms/privacy timestamps), user_consents_log, support_tickets, roles/permissions

Transactions required for: friend request acceptance, friendship creation, event seat allocation, event cancellation, referral approval, Table Talk capacity, Tribe membership changes. Seeders: interests catalog (~100), countries/cities, categories, roles, demo users/data (dev only), notification defaults.

---

## 25. BACKEND API

Versioned REST under `/api/v1/`: auth, profile, discover, recommendations, friends, follows, invitations, tribes, communities, messages, calls, events, table-talk, notifications, settings, ai, planner, admin, safety.
Consistent response envelope `{ success, data, message, errors?, meta? }`, request validation, auth middleware, authorization policies, pagination/filtering/sorting, rate limiting, error handling, generated API docs (OpenAPI/Scribe or equivalent). Never rely on frontend-only checks.

---

## 26. REAL-TIME AND BACKGROUND INFRASTRUCTURE

Queue workers for: email, push, audience broadcasts, AI processing, invitation processing, event reminders, expiration, analytics aggregation, social sync. Scheduler for: expiring events, ending Table Talks, cleaning expired invitations, scheduled notifications, analytics, temp-data cleanup. Retry/failure handling, dead-letter/failed-jobs view. No heavy broadcast inside an API request.

---

## 27. SECURITY AND PRIVACY

Secure password hashing, OAuth token encryption, authorization policies, API rate limits, input validation, file-upload validation (type, size, content sniffing), private media with signed URLs, XSS/CSRF/SQLi protection, sensitive-data protection, account deletion, data export, consent management, location privacy (never expose exact coordinates or full address), audit logging, security headers. Follow applicable data-protection rules and store policies.

---

## 28. PERFORMANCE, TESTING AND MOBILE BUILDS

**Performance:** efficient queries, eager loading, no N+1, pagination, image compression/thumbnails, caching, queues, indexes, small API payloads.
**Testing (real business logic):** signup, login, Google auth, onboarding, profile updates, discovery filters, friend requests/acceptance, follow/unfollow, Tribe creation/membership, 1:1 and group messaging, event creation, seat allocation, cancellation, referrals, Table Talk creation/expiration/targeting, notification delivery, AI Autopilot, privacy settings, account deletion. Edge cases: duplicate requests, simultaneous seat reservations, full events, expired invitations, blocked users, duplicate notifications, network failure, AI quota exhaustion, invalid AI JSON, unauthorized access. Fix all failing tests.
**Mobile:** inspect existing Android/iOS projects, preserve build and signing config, push notifications, deep linking, location/camera/gallery/microphone permissions, background notification handling, lifecycle, network failure handling. Produce Android APK/AAB when the environment allows. Provide iOS build instructions; **never claim an IPA exists unless actually built and signed.**

---

## 29. LANDING PAGE AND INVITATION EXPERIENCE

Public landing page: hero, product intro, features (Discover, Friends, Tribes, Events, Table Talk, AI Autopilot), screenshots, Android/iOS download buttons, FAQ, Privacy Policy, Terms. Dynamic invitation page `/invite/{secure-token}`: validate status, show sender's permitted info and message, download options, preserve attribution, redirect existing app users to the in-app invitation screen. Never expose private sender/recipient data.

---

## 30. EXECUTION PHASES (DO IN ORDER)

1. **Audit** — inspect repo; write the four documents; note reusable parts.
2. **Database rebuild** — backup, remove old schema, new migrations, models, relationships, seeders (Section 3).
3. **Auth and onboarding** — email, Google, verification, reset, 7-step onboarding with all forms from Section 6.
4. **Profiles and Discover** — profile management, interests, filters, recommender, swipe deck.
5. **Social audience, friends, follows, invitations** — requests, follows, contact discovery, Meta adapters, invitation links + deep links.
6. **Tribes and messaging** — Tribes, 1:1 and group chat, real-time.
7. **Events** — creation, RSVP, seats, waiting list, cancellations, referrals.
8. **Table Talk** — broadcast, targeting service, join, expiry, dashboard.
9. **Notifications and calls** — in-app, push, WebRTC calling.
10. **AI Autopilot** — provider layer, Autopilot, fallbacks.
11. **Settings and extras** — privacy, themes, language, safety, Planner.
12. **Admin panel** — moderation, analytics, audit logs.
13. **QA** — full test suite, performance, accessibility, bug fixing.
14. **Builds and deployment** — web, Android, iOS instructions, production runbook.

After each phase: migrations clean, tests green, `PROGRESS.md` updated, commit.

---

## 31. STRICT RULES

1. No static-only UI; every important button performs its real function.
2. Every form validates and saves real data (Section 5 and 6 are mandatory).
3. Every list loads real backend data.
4. Reusable components/services; clean architecture; no duplicated business logic.
5. No hardcoded user data; no exposed secrets.
6. Do not invent unsupported third-party API capabilities; no fake notifications, messaging, or AI.
7. Do not break existing mobile build configuration.
8. Do not delete production data; destructive DB work only in confirmed dev/staging after backup.
9. No unfinished TODOs in core functionality; do not stop after phase one.
10. Test each module before moving on; document every external credential.
11. Prefer free/self-hosted options where practical, without compromising security.

---

## 32. FINAL EXPECTED RESULT

A complete, polished, working platform: authentication, multi-step onboarding, profiles, interests, location discovery, suggestions, Facebook/Instagram (where API allows) and contact discovery, external invitations, friends, follows, Tribes, 1:1 and group messaging, Events with referrals, Table Talk with real-time broadcasts, notifications, voice/video calls, AI Autopilot (Gemini/OpenRouter), settings, privacy, dark/light mode, multilingual architecture, trust and safety, Smart Social Planner, admin dashboard and analytics, Android build, iOS project and instructions, public landing page and invitation page.

**FINAL INSTRUCTION:** Start by auditing the existing project, then rebuild it systematically in the existing repository. Do not only explain — implement, connect frontend and backend, run migrations, execute tests, fix errors and verify. Keep `PROGRESS.md` current (completed/pending modules, files changed, migrations, API endpoints, tests run, known limitations, credentials required). Prioritize a working, secure, maintainable product over superficial completeness.
