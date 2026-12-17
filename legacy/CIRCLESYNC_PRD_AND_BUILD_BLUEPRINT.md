# CircleSync — Product Requirements Document & Claude Code Build Blueprint

> **Version:** 1.1 | **Date:** 15 Dec 2026 | **Stack:** React Native (Expo) + Supabase | **Theme:** "Midnight Rose" — dark plum + refined pink (no blue, no light backgrounds)
> **Audience:** Claude Code (primary), founder, designers, future engineers.
> **Product one-liner:** *Six compatible strangers. One daily ritual. Thirty days to build trust. Eight weeks of real-world friendship.*

---

## 0. INSTRUCTIONS FOR CLAUDE CODE (READ FIRST)

You are the lead engineer building this app end to end. Follow these rules for the whole project.

### 0.1 Working agreements
1. **Build in the phase order in Section 17.** Finish a phase (all acceptance criteria) before starting the next. After every phase: run `npm run typecheck && npm run lint && npm test`, fix everything, then commit with message `phase-N: <summary>`.
2. **TypeScript strict mode everywhere.** No `any` unless commented with a reason.
3. **Never hardcode secrets.** Use `.env` (Expo `EXPO_PUBLIC_*` only for non-secret values). All secret keys (Anthropic, LiveKit secret, RevenueCat webhook secret, service role) live ONLY in Supabase Edge Function secrets.
4. **Security first:** every table has Row Level Security enabled with explicit policies. Never expose the service-role key to the client.
5. **Dev Time Machine (critical for testing):** implement `app_config.time_multiplier` and a dev-only "Time Machine" screen so the 30-day lock, daily prompts, and 8-week season can be tested in minutes (e.g. 1 "day" = 2 minutes). All time-based logic must go through a single `getEffectiveNow()` / SQL function `effective_now()`.
6. **Seed data & demo mode:** provide `supabase/seed.sql` plus a script that creates 40 fake users, forms 6 circles, and fills 10 days of answers so every screen can be demoed without real users.
7. **Accessibility & i18n from day one:** all strings via `i18next` (`en` + `ur`), support RTL layout for Urdu, minimum touch target 44px, dynamic font sizes, screen-reader labels.
8. **Do not add features not listed in this document.** If something is ambiguous, choose the simplest option and note it in `DECISIONS.md`.
9. **UI quality bar (mandatory):** follow Section 8 exactly. Every form uses `FormField` with label, leading icon, realistic placeholder, helper/error text; every password field has an Eye/EyeOff show/hide toggle; all icons via the `Icon` wrapper (lucide); no placeholders/lorem ipsum/TODO screens; every screen has loading, empty, error and offline states. Run the Section 8.12 checklist at the end of every phase.
10. **Keep a running `PROGRESS.md`** (phase checklist, what's done, what's blocked, manual steps needed from the founder such as creating accounts/keys).
11. **Manual steps you cannot do** (create Supabase project, LiveKit project, Apple/Google developer accounts, RevenueCat, API keys): list them clearly in `PROGRESS.md` under "Founder TODO" and continue building against local/mocked services.

### 0.2 Definition of Done (per feature)
- Works on iOS and Android (Expo Go or dev build) with loading, empty, error, and offline states.
- RLS policies written and tested.
- Unit tests for business logic (matching, reveal rules, time gates).
- Strings localized; no hardcoded text.
- No console errors/warnings.

### 0.3 Naming
Working name: **CircleSync** (the original concept docs call it "Tola"/"SameTable"). The group of six is called a **Circle**. Keep the app name in one constant (`APP_NAME`) so it is trivial to rename.

---

## 1. PRODUCT OVERVIEW

### 1.1 Vision
Replace performative, follower-driven social media with **small, consistent, mutual** relationships that move offline. CircleSync matches six compatible strangers into a **Circle**, gives them a daily ritual that builds real familiarity, unlocks video after 30 days, and then guides them through an **8-week offline Friendship Season** at partner cafés. After the season the Circle can stay together forever.

### 1.2 Core principles (every product decision must respect these)
| # | Principle | What it means in practice |
|---|-----------|---------------------------|
| 1 | **Six, not six thousand** | Fixed group of 6. No followers, no feed of strangers, no discovery scrolling. |
| 2 | **No scoreboard** | No likes, follower counts, streak shaming, or public metrics. |
| 3 | **Give to get** | Answers stay hidden until you submit yours. Reciprocity is the engine. |
| 4 | **Slow reveal** | Identity unlocks in stages (name → voice → photos → video → in person). Reduces looks-bias and creepiness. |
| 5 | **Safety by design** | Verification, public venues, AI moderation, easy exit, trusted contacts. |
| 6 | **Online is a bridge, not the destination** | Everything ladders toward meeting in person. |

### 1.3 Target users (launch)
- Ages 21–35, urban, new to a city / post-university / remote workers / introverts who want friends without dating-app energy.
- Launch city: configurable (`cities` table). Recommended launch strategy: one city, ~300 users to seed ~50 Circles.
- Cultural option for conservative markets (e.g. Pakistan): **women-only Circles**, **men-only Circles**, and **mixed Circles** selectable at onboarding; meetups always in public family-friendly cafés.

---

## 2. COMPETITOR RESEARCH & DIFFERENTIATION

> Based on knowledge of the market; **re-verify pricing/status before investor use** (this space moves fast).

| Competitor | What they do | Strength | Weakness we exploit |
|------------|--------------|----------|---------------------|
| **Timeleft** | Dinners with 4–6 strangers weekly, personality-based | Proven offline format, strong brand | One-off dinners, groups reshuffle each time → weak continuity; no online relationship phase |
| **222** | Curated dinners with strangers, app-matched | Simple, event-led | Same: episodic, no persistent group |
| **Bumble BFF / Hey! VINA** | 1:1 friend swiping | Large user base | Swipe fatigue, flaky chat, 1:1 pressure, dating-app behavior |
| **Meetup** | Interest events/groups | Huge catalog | Large groups, low intimacy, organizer-dependent |
| **Pie / Geneva / Discord** | Community chat | Strong community tooling | Big and noisy, no matching, no offline guidance |
| **BeReal / Locket** | Daily authentic sharing | Habit loop | Shallow, no relationship progression, no matching |
| **Slowly (penpals)** | Slow letters with strangers | Slow-reveal charm | 1:1 only, little retention, no offline path |

### 2.1 Our wedge (what makes CircleSync different)
**Continuity + ritual + progression.** Nobody combines (a) a *fixed* group of six, (b) a *daily reciprocal* ritual, (c) a *time-gated trust ladder*, and (d) a *structured offline season with AI host* ending in a *permanent circle*. Timeleft solves "meet strangers tonight"; we solve **"make real friends who stay."**

---

## 3. PRODUCT IMPROVEMENTS OVER THE ORIGINAL CONCEPT

The original concept is strong but has weak spots. These are the improvements baked into this PRD:

| # | Weakness in original idea | Improvement (and why) |
|---|---------------------------|-----------------------|
| 1 | **Ghosting kills a 6-person group** (one person disappears → group dies) | **Circle Health system**: soft nudges at 48h/72h, gentle circle notice at 5 days, **backfill seat** (replacement joins with a catch-up digest) allowed until day 10; circle can continue with min 4 members. |
| 2 | **30 days of only Q&A can become a chore** | **Rotating Host**: each day a different member is "Host" and picks (or AI-suggests) the prompt. Weekly **themes**, **Circle Moments** (surprise mini-challenges), and a **Friday Circle Voice Room** (audio-only, optional). |
| 3 | **No-likes can feel empty** | **Appreciation Notes**: private, text-only thank-yous (max 1/day/member, 140 chars). No counts shown publicly — just a warm "Sara appreciated your answer". |
| 4 | **Looks-bias & safety on day 1** | **Slow Reveal Ladder**: Day 1 first name + illustrated avatar → Day 4 voice notes → Day 10 photos → Day 30 video → Week 1 in person. |
| 5 | **Group video drop-off at day 30** | **Video Warm-up**: Day 25 "Meet Your Circle Soon" countdown, 3 optional 5-min "mini-calls" (audio-only) before full video. |
| 6 | **Offline season logistics (coordination hell)** | **AI Season Concierge**: proposes 3 time/café options per week based on everyone's availability; majority vote; auto-reminder; check-in via QR/geo. |
| 7 | **Awkward first meetups** | **AI Table Host**: each week has a themed, personalized activity card deck (based on their answers), with an "easy/medium/deep" intensity dial. |
| 8 | **Café partnerships hard to bootstrap** | Start with **5–10 hand-picked cafés**; give them a dashboard + guaranteed weekly covers; no tech integration required at MVP (QR check-in only). |
| 9 | **Safety liability for in-person meets** | Phone + ID/selfie verification, public venues only, live "I'm here" check-in, trusted-contact share, post-meetup safety pulse, one-tap SOS (share location with trusted contact). |
| 10 | **After the season, groups fade** | **Permanent Circle**: monthly AI "Circle Ritual" suggestions, shared memory book, optional "Next Season" (new city/activity themes), birthday reminders. |
| 11 | **Pure AI matching feels like a black box** | **Why You Matched** cards (transparent, uplifting explanations), plus a **Vibe Map** visual (not scores/percentages that create ranking). |
| 12 | **Users can't leave without drama** | **Graceful Exit**: "Step away" button — AI writes a kind, neutral note; user can pause for up to 14 days. |

---

## 4. USER PERSONAS

1. **Ayesha, 26, marketing manager, moved cities.** Busy, introverted, wants 3–4 real friends. Fears awkwardness and unsafe strangers. Needs: women-only option, verification, low-pressure ritual.
2. **Hamza, 29, remote developer.** Works from home, lonely. Wants shared interests (gaming, fitness, startups). Needs: interest-first matching, short video/voice, flexible time.
3. **Sana, 24, fresh graduate.** New to professional life. Wants a community. Needs: affordable season pass, café discounts.
4. **Daniel, 33, relocated expat.** Needs: language preference, fast matching, English-first.

---

## 5. COMPLETE USER JOURNEY

```
STAGE 0  Discover → Download → Landing & value story
STAGE 1  Sign up (phone OTP / Apple / Google) → Verify (selfie + phone)
STAGE 2  Onboarding: interests, personality (10 Qs), values, availability, circle type, city → Profile (slow-reveal settings)
STAGE 3  Matching: "Finding your Circle…" (waitlist → weekly matching run) → Match reveal ("Meet your Circle" with Why-You-Matched)
STAGE 4  Online Phase (Days 1–30): Daily prompt → answer to unlock → read others' → appreciation notes → Circle chat → rotating host → weekly theme → voice room
STAGE 5  Unlock (Day 30): Group video calling → Circle decides: "Start our Season?" (needs ≥4 yes votes)
STAGE 6  Season (Weeks 1–8): Weekly café meetup, AI activity cards, check-ins, weekly reflection
STAGE 7  Graduation: Memory Book, badges (private), "Continue as Permanent Circle?" vote
STAGE 8  Permanent Circle: monthly rituals, group calls, optional Next Season, referral to add "seat" friends (Circle+ only)
```

### 5.1 Detailed flows

**A. Registration & verification**
1. Splash → 3 value slides → "Get Started".
2. Auth options: Phone OTP, **Email + Password** (with show/hide eye toggle, forgot-password flow), Apple, Google. Full auth screen specs in Section 8.11.
3. Age gate: must be 18+ (DOB, stored as `date_of_birth`, never shown publicly).
4. Selfie verification (liveness check via provider; MVP: manual-review queue + AI face-match against profile photo).
5. Accept Terms, Privacy, Community Guidelines (explicit checkbox for each).

**B. Onboarding (target ≤ 6 minutes)**
1. Basics: first name, city, language(s), pronouns (optional), avatar (illustrated picker; real photo uploaded but locked until Day 10).
2. Circle type: Mixed / Women-only / Men-only; age band preference (±5 / ±8 / any).
3. Interests: choose 5–12 from categories + free-text "something weirdly specific I love".
4. Personality: 10 swipe-style questions (Big-Five short form) + 5 values questions (family, ambition, faith/culture comfort, adventure vs routine, social energy).
5. Goals: what do you want from Circle? (friends, accountability, hobby partners, city exploration, networking-lite).
6. Availability: weekday/weekend evening grid; preferred areas; budget comfort (café price range).
7. Notification time preference (for daily prompt).
8. Review profile → Submit → "You're in the pool".

**C. Matching moment**
- Matching runs weekly (cron; admin can trigger manually). User sees "Your Circle is forming (usually ≤7 days)".
- When matched: push notification → animated **Circle Reveal**: six avatar circles join one by one; each shows first name, three shared-interest chips, and a one-line "Why you fit".
- Users have **48 hours to Accept or Decline** (decline → return to pool with priority; limit 2 declines).
- Circle activates when ≥5 of 6 accept (6th may be backfilled).

**D. Daily ritual (Days 1–30)**
1. Prompt drops at user's chosen time (default 7:00 pm local).
2. User sees **locked cards** for the 5 other members ("Answer to unlock").
3. User answers by text / photo / voice (≤60s) / short video (≤30s, unlocked from Day 10 only for photos; video prompts only from Day 20 — see Slow Reveal).
4. After submit → cards unlock with a short reveal animation.
5. Optional: send an Appreciation Note (private) or reply in the Circle Thread (public to circle).
6. Prompts expire after 48 hours (late answers allowed, marked quietly as "late", no shaming).

**E. Day-30 unlock → Season**
1. Day 25: countdown + 3 optional audio mini-calls.
2. Day 30: "Group video unlocked" celebration; first video call guided by AI (3 icebreaker cards).
3. After the first call, **Season Vote** (≥4 of members) → pay for Season Pass (per person) → AI Concierge schedules Week 1.

**F. Offline Season (8 weeks)**
Weekly: Concierge proposes slots → vote → café confirmed → reminders (T-24h, T-2h) → check-in (QR at café + geo-verify) → AI activity deck in-app → post-meetup reflection (1-tap mood + optional note) → safety pulse.
Week themes: 1 Meet & Greet · 2 Story Swap · 3 Food & Culture · 4 Creative Day · 5 Active Day (walk/bowling) · 6 Deep Talk · 7 Give Back / Local Adventure · 8 Celebration + Memory Book.

**G. Permanent Circle**
Voting → private chat/voice/video continues, monthly AI "Ritual Pack", memory book, optional new season.

---

## 6. FEATURE BREAKDOWN

Legend: **P0** = MVP must-have, **P1** = Version 1, **P2** = Version 2, **P3** = long-term.

### 6.1 Module list
| ID | Module | Priority |
|----|--------|----------|
| M01 | Auth & Verification | P0 |
| M02 | Onboarding & Profile | P0 |
| M03 | AI Matching Engine | P0 |
| M04 | Circle (group) management | P0 |
| M05 | Daily Prompts & Reveal Engine | P0 |
| M06 | Media (voice / photo / short video) | P0 (voice, photo) / P1 (video) |
| M07 | Circle Thread (chat) & Appreciation Notes | P0 |
| M08 | Notifications | P0 |
| M09 | Safety, Moderation, Reporting | P0 |
| M10 | Circle Health & Backfill | P1 |
| M11 | Group Video Calls (LiveKit) | P1 |
| M12 | Season & Meetup Concierge | P1 |
| M13 | Café Directory & Partner Portal | P1 |
| M14 | AI Table Host (activity cards) | P1 |
| M15 | Payments & Subscriptions | P1 |
| M16 | Memory Book & Permanent Circle | P1/P2 |
| M17 | Admin Console | P0 (minimal) → P1 |
| M18 | Analytics & Experimentation | P1 |
| M19 | Referral / B2B (corporate, university) | P2 |
| M20 | Multi-city expansion, language packs | P3 |

### 6.2 MVP (P0) feature list — build these first
1. Phone/Apple/Google auth, profile, age gate.
2. Onboarding (interests, personality, values, availability).
3. Waitlist + weekly matching run + Circle reveal.
4. Circle home screen with six member cards.
5. Daily prompt with **hidden-until-answered** rule (enforced in DB via RLS, not just UI).
6. Answer types: text, voice note, photo.
7. Circle Thread (text chat, realtime) + Appreciation Notes.
8. Push notifications (prompt drop, member answered, circle formed, reminders).
9. Report / Block / Leave circle; basic AI text moderation; admin review queue.
10. Slow-reveal logic (avatar → voice → photo unlock by day).
11. Dev Time Machine + seed/demo data.
12. Minimal admin: approve verifications, view reports, trigger matching.

### 6.3 Version 1 features
Short video answers, Circle Health nudges + backfill, group video (day 30 gate), Season Vote, Season Pass payment, Café directory + weekly scheduling concierge + check-in, AI Table Host, Memory Book, Appreciation digest, RevenueCat subscriptions (Circle Plus), analytics.

### 6.4 Version 2 features
Partner café portal (self-serve), voice room (Friday), referral program, corporate/university Circles, interest-based "Next Season" themes, personalized AI recap videos, web companion (read-only memory book), widget (today's prompt).

### 6.5 Long-term
Multi-city/multi-country, Circle-to-Circle events (opt-in "Circle Meetups"), creator-led seasons (chefs, hiking guides), friend-graph health analytics for wellbeing research (opt-in, anonymized), on-device AI for privacy.

### 6.6 Explicitly NOT building (avoid scope creep)
Public profiles, follower counts, global feed, stories, DMs with non-circle members, dating features, gifting, public groups, algorithmic content feed.

---

## 7. SCREEN MAP & NAVIGATION

### 7.1 Navigation (Expo Router)
```
app/
 (auth)/           welcome, phone, otp, age-gate, verify-selfie, terms
 (onboarding)/     basics, circle-type, interests, personality, values, goals, availability, review
 (main)/           bottom tabs:
    index (Circle)     → Circle home (member cards, today's prompt, countdown to Day 30)
    today              → Daily prompt & answer composer & reveal
    thread             → Circle chat + appreciation notes
    season             → Journey: timeline Day 1→30→Season→Permanent; meetups, cafés
    me                 → Profile, privacy/reveal settings, safety center, subscription, settings
 circle/[id]/member/[userId]   member detail (reveals per stage)
 circle/[id]/video             group call room (post day 30)
 season/[id]/week/[n]          meetup detail, vote, check-in, activity deck
 safety/                       report, block, trusted contacts, SOS
 admin/                        (role-gated web or hidden route) verifications, reports, matching
 dev/time-machine              (dev builds only)
```

### 7.2 Key screens (must be designed with the pink dark system)
1. **Welcome** — gradient hero, six glowing circles forming a ring, CTA "Find my Circle".
2. **Circle Reveal** — animated six-seat ring; tapping seat shows first name + shared interests.
3. **Circle Home** — ring of six avatars (filled ring segment = answered today), "Today's prompt" card, Day-N progress arc to unlock, health ribbon (private to user).
4. **Today** — prompt card, answer composer (text/voice/photo), after-submit reveal carousel of five answers.
5. **Thread** — chat with system messages (e.g. "Host today: Maya"), appreciation notes sheet.
6. **Journey** — vertical timeline with locked/unlocked milestones.
7. **Meetup Detail** — café card, map, 3 slot options (vote), RSVP, check-in button, activity deck.
8. **Video Room** — 6-tile grid, AI icebreaker drawer, reaction-free (no emoji counts), leave button.
9. **Safety Center** — trusted contacts, SOS, report history, block list.
10. **Memory Book** — auto-generated scrapbook of best answers, photos, meetup moments (private to circle).

---

## 8. DESIGN SYSTEM v2 — "MIDNIGHT ROSE" (PINK, DARK, NO BLUE) + PROFESSIONAL UI STANDARD

**Direction:** premium, warm, intimate. Deep plum-black surfaces, layered with rose tints; vivid pink used with discipline so it feels expensive, not loud. **No blue hues anywhere. No light/white backgrounds.** Light colors are used only for text/icons on dark surfaces.

> **Non-negotiable quality bar:** this must look and behave like a shipped, paid-for product. No lorem ipsum, no "TODO" screens, no emoji used as UI icons, no unlabeled icon-only buttons, no raw/unstyled inputs, no default system alerts for app flows. Every screen has loading, empty, error, and offline states. Every form follows Section 8.5–8.9 exactly.

### 8.1 Color tokens (`src/theme/colors.ts`)

**Neutrals (plum-black, layered for depth)**
| Token | Hex | Use |
|-------|-----|-----|
| `bg` | `#0B0309` | App background (deepest) |
| `bgElevated` | `#140610` | Screen sections, tab bar |
| `surface` | `#1C0A16` | Cards |
| `surfaceRaised` | `#261120` | Inputs, raised cards, bottom sheets |
| `surfaceHigh` | `#321929` | Pressed states, selected rows |
| `border` | `#4B2140` | Dividers, input outlines |
| `borderStrong` | `#6A2E59` | Hover/focused container outlines |
| `overlay` | `#0B0309CC` | Modal scrim (80%) |

**Brand pinks**
| Token | Hex | Use |
|-------|-----|-----|
| `primary` | `#FF3E9D` | Accent color for icons, links, focus ring, active tab, progress |
| `buttonFrom` | `#E91E86` | Primary button gradient start (white text passes contrast) |
| `buttonTo` | `#B3155A` | Primary button gradient end |
| `primaryPressed` | `#D81B7E` | Pressed state |
| `blush` | `#FF8FC0` | Secondary accent, info states (replaces blue), tags |
| `petal` | `#FFC2DD` | Chip text, subtle highlights |
| `raspberry` | `#C2185B` | Badges, deep accents |
| `orchid` | `#E04FD6` | Rare highlight (celebration only) |
| `gold` | `#FFC166` | Milestones, Plus/Crown, unlock celebration |

**Semantic**
| Token | Hex | Use |
|-------|-----|-----|
| `success` | `#3DDC97` | Verified, joined, valid field |
| `warning` | `#FFB84D` | Gentle nudges |
| `danger` | `#FF5470` | Errors, destructive, SOS |
| `info` | `#FF8FC0` | Informational (use blush, never blue) |

**Text**
| Token | Hex | Use |
|-------|-----|-----|
| `textPrimary` | `#FFF4F9` | Main text |
| `textSecondary` | `#E2B5CC` | Supporting text |
| `textMuted` | `#B58AA0` | Captions, helper text (≥4.5:1 on `surface`) |
| `placeholder` | `#946A83` | Input placeholders |
| `textOnPrimary` | `#FFFFFF` | Text on primary buttons (weight 700) |

**Six member colors** (avatar rings & answer cards; all pink-spectrum, no blue): `#FF3E9D`, `#FF8FC0`, `#E04FD6`, `#FF6B8A`, `#FFC166`, `#C2185B`.

**Gradients:** `brand` = `buttonFrom → buttonTo` (135°); `glow` = radial `#FF3E9D40 → transparent`; `night` = `bg → surface` (vertical); `sheen` = subtle top-left `#FFFFFF10 → transparent` on cards.

**Usage ratio (60/30/10):** ~70% dark neutrals, ~20% rose-tinted surfaces/borders, ~10% bright pink accents. Never fill large areas with bright pink.

**Elevation on dark UI:** do not rely on drop shadows. Use layered surfaces + 1px `border`, and a soft `glow` only for focused/primary/celebration elements.

**Reference implementation:**
```ts
// src/theme/colors.ts
export const colors = {
  bg: '#0B0309', bgElevated: '#140610', surface: '#1C0A16', surfaceRaised: '#261120', surfaceHigh: '#321929',
  border: '#4B2140', borderStrong: '#6A2E59', overlay: '#0B0309CC',
  primary: '#FF3E9D', buttonFrom: '#E91E86', buttonTo: '#B3155A', primaryPressed: '#D81B7E',
  blush: '#FF8FC0', petal: '#FFC2DD', raspberry: '#C2185B', orchid: '#E04FD6', gold: '#FFC166',
  success: '#3DDC97', warning: '#FFB84D', danger: '#FF5470', info: '#FF8FC0',
  textPrimary: '#FFF4F9', textSecondary: '#E2B5CC', textMuted: '#B58AA0', placeholder: '#946A83', textOnPrimary: '#FFFFFF',
  members: ['#FF3E9D', '#FF8FC0', '#E04FD6', '#FF6B8A', '#FFC166', '#C2185B'],
} as const;
```
Set the status bar to light content, Android navigation bar color to `bg`, and `userInterfaceStyle: "dark"` in `app.json`.

### 8.2 Typography
- Headings: **Sora** (600/700). Body: **Inter** (400/500/600). Urdu: **Noto Nastaliq Urdu** (RTL), with increased line height.
- Scale: display 32/40, h1 26/34, h2 20/28, h3 17/24, body 16/24, bodySmall 14/20, caption 12/16. Respect system font scaling (cap at 1.3×).
- Numbers in tabular style for timers/countdowns.

### 8.3 Spacing, radius, motion
- 4pt grid; screen horizontal padding 20; section gap 24.
- Radius: card 20, sheet 28 (top), button 16, input 14, chip 999, avatar full.
- Motion: spring animations (Reanimated), screen transitions 250ms, reveal/unlock 600ms blur-to-clear + soft haptic, skeleton shimmer in `surfaceRaised → surfaceHigh`. Honor "Reduce Motion".
- Haptics: light on selection, medium on submit/success, warning on error (via `expo-haptics`).

### 8.4 Icon system (mandatory)
- **Library:** `lucide-react-native` (stroke 1.75, size 20 default / 24 nav / 16 inline). Social brand logos (Apple, Google) via `@expo/vector-icons` (`AntDesign`) or bundled SVGs. **Verify every icon name exists in the installed version of lucide before using it; if a name differs, use the closest equivalent.**
- Create one `<Icon name="..." />` wrapper in `src/components/ui/Icon.tsx` that maps semantic names to lucide components, enforces size/color tokens, and sets `accessibilityElementsHidden` when decorative. No screen imports lucide directly.
- **Icon-only buttons must have `accessibilityLabel` and a 44×44 touch area.**
- Active icons use `primary`; inactive use `textMuted`. Tab bar active icon gets a soft pink glow pill behind it.

**Icon map (semantic → lucide)**
| Where | Icon(s) |
|-------|---------|
| Tab: Circle | `CircleDot` (or `Users`) |
| Tab: Today | `Sparkles` |
| Tab: Thread | `MessagesSquare` |
| Tab: Journey | `Route` |
| Tab: Me | `UserRound` |
| Phone / Email / Password | `Phone` / `Mail` / `Lock` |
| Password show / hide | `Eye` / `EyeOff` |
| Name / Birthday / City | `User` / `Calendar` / `MapPin` |
| Language / Theme-ish settings | `Languages` / `Settings` |
| Camera / Gallery / Mic / Video | `Camera` / `Image` / `Mic` / `Video` |
| Record stop / Play / Pause | `Square` / `Play` / `Pause` |
| Send / Reply | `Send` / `CornerUpLeft` |
| Appreciation | `HeartHandshake` (or `Heart`) |
| Locked answer / Unlocked | `Lock` / `LockOpen` |
| Verified / Safety | `BadgeCheck` / `ShieldCheck` |
| Report / Block / Leave | `Flag` / `Ban` / `LogOut` |
| SOS / Trusted contacts | `Siren` / `Contact` |
| Notifications on / off | `Bell` / `BellOff` |
| Café / Map / Directions / QR check-in | `Coffee` / `Map` / `Navigation` / `QrCode` |
| Time / Countdown | `Clock` / `Timer` |
| Video call controls | `Mic`, `MicOff`, `Video`, `VideoOff`, `SwitchCamera`, `PhoneOff` |
| Plus / Premium | `Crown` |
| Payments | `CreditCard`, `Receipt` |
| Share / Download / Memory Book | `Share2` / `Download` / `BookHeart` |
| Success / Error / Info / Warning | `CircleCheck` / `CircleAlert` / `Info` / `TriangleAlert` |
| Offline / Retry | `WifiOff` / `RefreshCw` |
| Navigation | `ChevronLeft`, `ChevronRight`, `X`, `Check`, `MoreHorizontal`, `Search`, `Pencil`, `Trash2` |

### 8.5 Form anatomy (applies to EVERY form)
Every input is rendered by `FormField` (wraps react-hook-form `Controller` + zod) and has:
1. **Label above the field** (14px, `textSecondary`, 600). Never use the placeholder as the label.
2. **Leading icon** inside the field (muted → `primary` when focused).
3. **Realistic placeholder** (see 8.7) in `placeholder` color — an example, not an instruction.
4. **Helper text** below (12px, `textMuted`) when useful.
5. **Error text** below replacing helper: `CircleAlert` icon + message in `danger`; field border turns `danger`.
6. **Trailing action** where relevant: eye toggle, clear (`X`), spinner, success `CircleCheck`.
7. **States:** default (border `border`), focused (border `primary` + soft glow), filled, error, success, disabled (50% opacity, no glow), read-only.
8. Height 56, radius 14, background `surfaceRaised`, horizontal padding 16.

**Behavior rules**
- Libraries: `react-hook-form` + `@hookform/resolvers/zod`. Validation mode: `onBlur` first, then `onChange` after first error. On submit failure → scroll to and focus the first invalid field + warning haptic.
- Keyboard: `react-native-keyboard-controller` (or `KeyboardAvoidingView` fallback); `returnKeyType` chain (`next` → `next` → `done`), pressing next focuses the next field via refs; tap outside dismisses keyboard; `ScrollView` with `keyboardShouldPersistTaps="handled"`.
- Correct keyboard type, `autoComplete`, `textContentType`, `autoCapitalize`, `autoCorrect` per field (see 8.6).
- Primary submit button is disabled until the form is valid **or** shows inline errors on press (pick: show errors on press, don't leave users guessing). Button shows spinner + disables on submit to prevent double-submit.
- Preserve typed values across errors; never clear a form on failure.
- Autosave onboarding steps; resume where the user left off.

### 8.6 Field specifications

**A. Password field — `PasswordInput` (mandatory pattern, used for login, sign-up, change password, reset)**
- Leading `Lock` icon; trailing **`Eye` / `EyeOff` toggle button** that switches `secureTextEntry`.
- Default hidden (`EyeOff` icon shown means "currently hidden, tap to show" — choose one convention and keep it everywhere: **show `Eye` while hidden; show `EyeOff` while visible**).
- Toggle button: `accessibilityRole="button"`, `accessibilityLabel` = "Show password" / "Hide password", 44×44 hit slop, light haptic, **keeps focus and cursor position** (don't blur the input; avoid remount flicker on Android by toggling `secureTextEntry` prop only).
- Props: `autoCapitalize="none"`, `autoCorrect={false}`, `spellCheck={false}`, `textContentType` = `password` (login) / `newPassword` (sign-up/change) / `oneTimeCode` (OTP only), `autoComplete` = `password` / `new-password` / `current-password`, `importantForAutofill="yes"`.
- **Sign-up / change password extras:** live requirements checklist (✓ at least 8 characters, ✓ one letter, ✓ one number; each row turns `success` with `CircleCheck` when met), a 4-segment **strength meter** (weak → strong using `danger → warning → success`), and a **Confirm password** field that shows a green `CircleCheck` when it matches or a red mismatch message.
- Never log passwords; never include them in analytics or error reports.
- Login screen includes **"Forgot password?"** link → reset flow (email OTP / magic link via Supabase) with success confirmation screen.

**B. Email field:** `Mail` icon, `keyboardType="email-address"`, `autoCapitalize="none"`, `textContentType="emailAddress"`, `autoComplete="email"`, trim + lowercase on blur, zod `.email()`.

**C. Phone field — `PhoneInput`:** country selector chip with flag + dial code (bottom-sheet searchable list), default country from device locale (e.g. `+92`), numeric keyboard, live formatting and validation with `libphonenumber-js`, `textContentType="telephoneNumber"`, `autoComplete="tel"`.

**D. OTP — `OTPInput`:** 6 individual boxes, auto-advance, backspace goes back, **paste support**, SMS autofill (`textContentType="oneTimeCode"`, `autoComplete="sms-otp"`), auto-submit when 6 digits entered, shake + `danger` outline on wrong code, **resend countdown (30s)** then "Resend code" link, "Change number" link, loading + success states.

**E. Name fields:** `User` icon, `autoCapitalize="words"`, `textContentType="givenName"`, trims, allows letters/spaces/hyphens/apostrophes and non-Latin scripts, 2–30 chars.

**F. Date of birth — `DatePickerField`:** `Calendar` icon, opens native date picker (iOS bottom sheet / Android dialog), displays localized format, validates **18+** with clear message, max date = today − 18y; never allow typing invalid dates.

**G. Select / City — `SelectField`:** opens a **bottom sheet** with search (`Search` icon), list with `Check` on selected, empty state "No matches", supports i18n.

**H. Chips (interests):** multi-select with `Check` micro-icon when selected, counter ("7 of 12 selected"), min/max validation, horizontal wrap, haptic on select, search filter on top, "Add your own" free-text chip.

**I. Text area (answers, bio, report details):** auto-grow, character counter bottom-right ("42 / 280"), color changes to `warning` at 90% and `danger` at limit.

**J. Search field:** `Search` icon leading, `X` clear trailing, debounced (300ms).

**K. Toggles / checkboxes / sliders:** custom `Switch` (pink track), `Checkbox` with `Check` icon (used for Terms/Privacy/Guidelines consent, each with tappable link text), `Slider` for age range.

**L. Voice recorder:** big mic button with pulsing pink glow, live timer + waveform, `Square` to stop, preview with `Play/Pause`, `Trash2` to discard, `Send` to submit, permission-denied state with deep link to settings, max 60s with progress ring.

**M. Photo picker:** `Camera` + `Image` options in a bottom sheet, preview with crop, compress to ≤1600px, progress indicator on upload, retry on failure.

### 8.7 Placeholder & microcopy standard
Use **real example values** as placeholders. Never "Enter text here".

| Field | Label | Placeholder | Helper / validation copy |
|-------|-------|-------------|--------------------------|
| First name | First name | `e.g. Ayesha` | "This is what your Circle will call you." |
| Email | Email address | `name@example.com` | Error: "Enter a valid email address." |
| Phone | Mobile number | `300 1234567` | "We'll send a 6-digit code. Standard rates may apply." |
| Password | Password | `At least 8 characters` | Checklist (8.6-A) |
| Confirm password | Confirm password | `Re-enter your password` | "Passwords don't match." |
| Date of birth | Date of birth | `DD / MM / YYYY` | "You must be 18 or older. Never shown to others." |
| City | City | `Search your city` | "Circles are formed within one city." |
| Interests search | — | `Search interests, e.g. hiking` | — |
| Free-text interest | Something you're weirdly into | `e.g. restoring vintage cameras` | "Optional. Helps us find your people." |
| Daily answer | Your answer | `Share your thoughts…` | Counter |
| Circle message | — | `Say something to your Circle…` | — |
| Appreciation note | — | `Tell {name} what you liked…` | "Private — only {name} will see this." |
| Report details | Details | `Tell us what happened (optional)` | "Our team reviews every report." |
| Trusted contact name | Name | `e.g. Mom` | — |
| Trusted contact phone | Phone | `300 1234567` | "We'll only alert them if you press SOS." |
| Verification | — | — | "Take a clear selfie in good light. This is never shown to anyone." |

**Error copy rules:** human, specific, blame-free, with a fix. Examples: "That code didn't match. Try again or request a new one." · "This email is already registered. Log in instead?" · "Incorrect email or password." (do not reveal which) · "No connection. Your answer is saved and will send when you're back online."

### 8.8 Validation rules (zod schemas in `src/features/*/schemas.ts`)
- Email: valid format, max 254. Password: min 8, max 72, ≥1 letter, ≥1 number (do not forbid special chars/spaces). Phone: valid E.164 via libphonenumber. Name: 2–30. DOB: valid date, age ≥ 18. Interests: 5–12 selected. Answer text: 1–1,000 chars (text kind). Appreciation: ≤140. Thread message: 1–2,000.
- Server re-validates everything (never trust client). Map server errors to field errors where possible.

### 8.9 Buttons, feedback & system UI
- **Button variants:** `primary` (brand gradient, white bold text), `secondary` (surfaceRaised + border, pink text), `ghost` (text only), `danger` (danger fill), `icon`. Sizes: lg 56 / md 48 / sm 36. States: default, pressed (scale 0.98 + darker), loading (spinner replaces label, width stable), disabled. Optional leading/trailing icon.
- **Toasts** (not system alerts) for success/info/error: icon + message, auto-dismiss 3s, swipe to dismiss, top inset-aware.
- **Dialogs/bottom sheets** for confirmations (leave circle, block, delete account) with clear destructive styling and icon; destructive confirm requires a deliberate tap.
- **Empty states:** large pink-tinted icon in a glowing circle + title + one-line explanation + action button (e.g. no notes yet, no meetups yet).
- **Skeletons** for all lists/cards; **pull-to-refresh** (pink tint); **error boundary** screen with `RefreshCw` retry; **offline banner** with `WifiOff`.
- **Safe areas:** use `react-native-safe-area-context` on every screen; tab bar respects bottom inset.
- **App identity:** adaptive app icon (pink ring-of-six mark on `bg`), splash with brand gradient and logo, consistent status/nav bar colors.

### 8.10 Component library to build (`src/components/ui`)
`Icon`, `Button`, `IconButton`, `FormField`, `TextField`, `PasswordInput`, `PasswordStrength`, `PhoneInput`, `OTPInput`, `DatePickerField`, `SelectField`, `SearchField`, `TextArea`, `Chip`, `ChipGroup`, `Checkbox`, `Switch`, `Slider`, `Card`, `ListItem`, `SectionHeader`, `Avatar` (illustrated + photo-locked variant + member ring color), `CircleRing`, `MemberSeat`, `LockedAnswerCard`, `AnswerCard`, `VoiceRecorder`, `VoicePlayer`, `PromptCard`, `ProgressArc`, `ProgressBar`, `TimelineItem`, `BottomSheet`, `Dialog`, `Toast`, `Banner`, `EmptyState`, `Skeleton`, `SegmentedControl`, `Badge`, `Divider`, `ScreenContainer` (safe area + keyboard + scroll).
Create a hidden `/dev/ui-kit` screen showing **every component in every state** (default, focused, error, success, disabled, loading) — this is the visual QA reference.

### 8.11 Auth & account screens (fully specified)
Auth methods: **Phone OTP**, **Email + Password**, **Apple**, **Google**.
1. **Welcome:** brand gradient hero, six glowing member circles forming a ring, headline + subline, buttons: "Continue with phone" (primary, `Phone`), "Continue with email" (secondary, `Mail`), Apple / Google (secondary with brand icons), tiny legal text with links.
2. **Sign up (email):** First name, Email, Password (with checklist + strength), Confirm password, Terms/Privacy/Guidelines checkboxes (all required), "Create account" button.
3. **Log in:** Email, Password (eye toggle), "Forgot password?" link, "Log in" button, divider "or", social buttons, "New here? Create account" link.
4. **Phone flow:** Phone input → OTP screen (Section 8.6-D) → age gate (DOB field).
5. **Forgot / reset password:** email → "Check your inbox" confirmation (`Mail` icon) → new password + confirm → success toast → login.
6. **Verify selfie:** camera frame guide, lighting tips with icons, retake/submit, "Under review" status screen with `ShieldCheck`.
7. **Settings → Security:** change password (current/new/confirm, all with eye toggles), sign out of all devices, delete account (type-to-confirm dialog).
8. Session persistence in `expo-secure-store`; biometric unlock (Face ID / fingerprint, `expo-local-authentication`) as an optional setting (P1).

### 8.12 Professional polish checklist (Claude Code must verify before finishing each phase)
- [ ] Every input uses `FormField` with label, icon, realistic placeholder, helper/error text.
- [ ] Every password field has the Eye/EyeOff toggle with correct accessibility labels.
- [ ] No hardcoded colors outside `colors.ts`; no blue/light backgrounds anywhere.
- [ ] Every screen has loading (skeleton), empty, error, and offline states.
- [ ] All icons come from the `Icon` wrapper; every icon-only button has an accessibility label.
- [ ] Keyboard never covers inputs; return-key navigation works; taps outside dismiss keyboard.
- [ ] Haptics and animations present but respect Reduce Motion.
- [ ] No system `Alert.alert` for product flows (only for OS permission fallbacks).
- [ ] Text contrast ≥ 4.5:1 for body text; touch targets ≥ 44×44.
- [ ] RTL (Urdu) layout verified: icons that imply direction (chevrons, send, back) are mirrored.
- [ ] Verified on small (iPhone SE / 360dp) and large screens, and with 1.3× font scale.
- [ ] Screenshots of each screen captured in `docs/screens/` for review.

---

## 9. AI INTELLIGENCE DESIGN

### 9.1 Matching engine (the core IP)

**Inputs per user:** interests (tags + free text), personality vector (Big Five short, 5 floats 0–1), values vector (5 floats), goals, availability grid, city, language, circle type, age, past-circle feedback.

**Stage 1 — Hard filters (never violated):**
- Same city (or same metro cluster), compatible circle type & age bands, shared language, ≥2 overlapping weekly availability slots across the group, no blocks/reports between any pair, no previous shared Circle.

**Stage 2 — Pairwise compatibility score** `S(i,j) ∈ [0,1]`:
```
S = 0.35 * interestSim      // cosine of pgvector embeddings (interests + free text + goals)
  + 0.20 * valuesSim        // 1 - normalized L1 distance on values vector
  + 0.15 * goalsOverlap     // Jaccard on goals
  + 0.15 * personalityFit   // similar on agreeableness/openness; "complementary" on extraversion
  + 0.10 * availabilityOverlap
  + 0.05 * novelty          // small bonus for different neighborhoods/professions (anti-echo-chamber)
```

**Stage 3 — Group formation (size 6):**
- Greedy seeding + local-search swap optimization:
```
groupScore(G) = 0.5 * mean(S over all pairs)
              + 0.3 * min(S over all pairs)         // protects the weakest link
              + 0.2 * balanceScore(G)               // spread of extraversion, gender (if mixed), age
```
- Algorithm: sort pool by waiting time → pick seed → add the member that maximizes groupScore until size 6 → run 200 swap iterations with remaining pool → accept if improved → repeat.
- Constraints: ≤1 "very introverted" per 2 members cap; ensure each member has ≥2 members with S ≥ 0.6 (everyone has someone to bond with fast).
- Waiting-time boost: users waiting >14 days get priority and a relaxed min-score threshold.

**Stage 4 — Explanations (Claude):** For each member, generate "Why you fit" in 1 sentence, using only data the other members consented to share.

**Cold start:** if pool < 6 in a city → "Founding Circle" waitlist with a visible progress bar ("38 of 60 people needed for your city to open").

**Learning loop:** after Day 7, Day 30, and after each meetup collect 1-tap feedback ("Do you feel closer to this Circle?", per-member "Would meet again?" privately). Use to tune weights offline (V2).

### 9.2 Daily prompt generation
- **Prompt arc (30 days):** Week 1 *Light & Lovely*, Week 2 *Stories & Moments*, Week 3 *Values & Dreams*, Week 4 *Real Talk & Anticipation*.
- **Generation:** a curated bank of ~150 prompts (seed file in Section 20) + AI personalization: given the circle's shared interests and last 3 days' sentiment, pick/adapt tomorrow's prompt. Host member can accept, edit, or swap the AI suggestion.
- **Guardrails:** no prompts about trauma, religion/politics (unless the circle opted in), money amounts, exact locations, or romantic history before Day 14.

### 9.3 Group engagement AI ("the Circle Guide")
| Trigger | Action |
|---------|--------|
| Member silent 48h | Gentle private nudge: "Your Circle would love to hear from you 💗" |
| Thread quiet 24h | Suggest a conversation starter referencing a recent answer |
| Two members share an uncommon interest | "Fun fact" card connecting them |
| Day 7 / 14 / 21 / 28 | Circle recap: highlights of the week (no scoring) |
| Pre-meetup | Personalized activity deck (Section 9.4) |
| Post-meetup | Reflection prompt + "inside joke" capture for Memory Book |

### 9.4 AI Table Host (activity cards)
- Each week: 6–8 cards, **intensity dial** (Easy/Medium/Deep), personalised from answers (e.g., "Omar, tell us about the hiking story you shared on Day 9").
- Also includes: a small mini-game (e.g., "Two truths, one café order"), a "pass-the-phone" photo challenge, and a closing gratitude round.
- Output format (JSON): `{ week, intensity, cards: [{ id, type, title, body, duration_min }] }`.

### 9.5 Compatibility analysis ("Vibe Map")
Visual radar/constellation of the *Circle* (not individuals): shows shared interests, energy balance, humor style — framed positively, no rankings or percentages for individuals.

### 9.6 AI Safety & moderation pipeline
1. **Pre-send text check** (fast): regex + moderation model for harassment, hate, sexual content, self-harm, scams, contact-info sharing before Day 10 (phone numbers, socials, payment requests).
2. **Image moderation** on upload (nudity, violence, minors, faces for avatar rules).
3. **Voice notes:** transcribe (Whisper-class model) → text moderation asynchronously; flagged → hidden pending review.
4. **Behavior signals:** rapid pairing attempts, copy-paste messages to multiple circles, off-platform push, hostility patterns → risk score → admin queue.
5. **Self-harm / crisis detection:** soft response with local helpline info and alert to human trust team; never auto-ban.
6. **Human in the loop:** every AI flag above medium severity goes to the review queue; users can appeal.

### 9.7 AI infrastructure
- **LLM:** Anthropic Claude API via Supabase Edge Functions (key never on device). Use a fast, low-cost model for prompts/nudges/moderation triage; a stronger model for activity decks and "why you fit".
- **Embeddings:** call an embedding API from the Edge Function; store in `profiles.interest_embedding vector(1024)` (use pgvector). Keep the dimension in a single constant.
- **Prompt registry:** store prompts in `supabase/functions/_shared/prompts/*.ts`, versioned; log `ai_jobs` with model, tokens, latency, cost.
- **Cost controls:** cache, batch cron jobs, hard monthly budget flag in `app_config`, fallback to curated bank if AI fails.
- **Privacy:** redact PII before sending to LLMs; no training on user data; document in Privacy Policy.

---

## 10. TECHNICAL ARCHITECTURE

### 10.1 Stack (decisions & reasons)
| Layer | Choice | Why |
|-------|--------|-----|
| Mobile | **React Native + Expo (SDK latest) + TypeScript**, Expo Router | Fast dev, OTA updates, one codebase |
| State | **Zustand** (UI/session) + **TanStack Query** (server cache) | Simple, scalable |
| Styling | **StyleSheet + theme tokens** (optionally NativeWind) | Consistent design system |
| Animations | **react-native-reanimated**, **moti**, **lottie-react-native** | Reveal animations |
| Backend | **Supabase** (Postgres, Auth, Storage, Realtime, Edge Functions, pg_cron, pgvector) | Matches founder's choice; low ops |
| Realtime chat | Supabase Realtime (Postgres changes + presence) | Enough for 6-person groups |
| Video | **LiveKit Cloud** (`@livekit/react-native`) | Great multi-party RN support; Supabase Edge Function mints tokens |
| Push | **Expo Notifications** (+ FCM/APNs) | Simple |
| Payments | **RevenueCat** (in-app subscriptions) + **Stripe** (physical-world Season Pass, where store rules permit) | See Section 15.4 |
| Media | Supabase Storage + client compression (`expo-image-manipulator`, `expo-av`/`expo-audio`, `expo-video-thumbnails`) | Simple pipeline |
| Maps | `react-native-maps` + Google Places for café lookup | Standard |
| Analytics | PostHog (events, funnels, feature flags) | Product analytics + experiments |
| Errors | Sentry | Crash/error monitoring |
| CI/CD | EAS Build/Submit/Update + GitHub Actions | Standard |
| Admin | Supabase Studio + small protected web admin (Next.js, P1) | Keep MVP lean |

### 10.2 High-level architecture
```
 [ React Native App ] ──HTTPS/WS──> [ Supabase ]
      │                                │  Auth (JWT) → RLS on Postgres
      │                                │  Realtime (chat, presence)
      │                                │  Storage (media, signed URLs)
      │                                └─ Edge Functions (Deno)
      │                                      ├─ AI: embed, match-explain, prompts, activity-deck, moderation
      │                                      ├─ matching-run (cron)  ─ health-check (cron) ─ unlock-video (cron)
      │                                      ├─ livekit-token
      │                                      ├─ revenuecat-webhook / stripe-webhook
      │                                      └─ notifications dispatcher (Expo push)
      └──── WebRTC ────> [ LiveKit Cloud ]
```

### 10.3 Repository structure
```
circlesync/
 ├─ app/                      # Expo Router screens
 ├─ src/
 │   ├─ components/ui/        # design system
 │   ├─ components/features/  # CircleRing, PromptCard, etc.
 │   ├─ features/             # auth, onboarding, circle, prompts, thread, season, safety, video
 │   │   └─ <feature>/{api.ts, hooks.ts, store.ts, types.ts, utils.ts, __tests__}
 │   ├─ lib/                  # supabase client, query client, time (effective now), i18n, analytics
 │   ├─ theme/                # colors, typography, spacing
 │   ├─ i18n/                 # en.json, ur.json
 │   └─ types/                # generated db types (supabase gen types)
 ├─ supabase/
 │   ├─ migrations/           # SQL (numbered)
 │   ├─ functions/            # edge functions + _shared
 │   ├─ seed.sql
 │   └─ config.toml
 ├─ scripts/                  # seed-demo.ts, simulate-matching.ts
 ├─ docs/ (PRD.md, DECISIONS.md, PROGRESS.md, API.md)
 ├─ .env.example
 └─ eas.json
```

### 10.4 Environment variables (`.env.example`)
```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_LIVEKIT_URL=
EXPO_PUBLIC_POSTHOG_KEY=
EXPO_PUBLIC_SENTRY_DSN=
EXPO_PUBLIC_REVENUECAT_IOS_KEY=
EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=
# Edge Function secrets (set with `supabase secrets set`, NEVER in client):
ANTHROPIC_API_KEY=
EMBEDDING_API_KEY=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
REVENUECAT_WEBHOOK_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
EXPO_ACCESS_TOKEN=
```

### 10.5 Authentication
- Supabase Auth: phone OTP, email + password (with reset flow), Apple, Google. Store session in `expo-secure-store`. Optional biometric unlock (P1).
- Roles via `profiles.role` (`user | moderator | admin`); admin/mod enforced in RLS and Edge Functions (never trust the client).
- Rate limiting on OTP and key RPCs; device-level attestation (App Attest / Play Integrity) in V1.

### 10.6 Real-time communication
- **Chat/answers:** Supabase Realtime channel per circle: `circle:{id}`; subscribe to `circle_messages`, `responses` (RLS-filtered), and presence (who is in the app now, no "last seen").
- **Video:** `livekit-token` Edge Function verifies (a) user is an active circle member, (b) `video_unlocks_at <= effective_now()`, then returns a 1-hour room token. Room name = `circle_{id}`.

### 10.7 Notifications (Expo push)
| Event | Copy tone | Timing |
|-------|-----------|--------|
| Circle formed | "Your Circle is ready 💗 Meet them" | immediate |
| Daily prompt | "Today's question from {Host}" | user's chosen time |
| Someone answered | "Maya answered. Answer to unlock theirs" (no content leak) | batched, max 2/day |
| Appreciation note | "Someone appreciated your answer" (reveals sender in-app) | immediate |
| Nudge | "Your Circle misses you" | 48h silence |
| Day 25 / 30 | countdown / "Video unlocked" | scheduled |
| Meetup reminders | T-24h, T-2h, "check in" | scheduled |
Quiet hours respected (22:00–08:00 local). Per-category toggles in Settings.

### 10.8 Offline & performance
- TanStack Query persistence for last circle state; optimistic updates for messages.
- Image/voice upload with retry queue. Target cold start < 2.5s, list scrolling 60fps (FlashList for threads).

---

## 11. DATABASE DESIGN (Supabase / Postgres)

> Create as numbered migrations in `supabase/migrations/`. Enable extensions: `pgcrypto`, `vector`, `pg_cron`, `pg_net`.

### 11.1 Core schema (SQL)
```sql
-- 0001_init.sql
create extension if not exists pgcrypto;
create extension if not exists vector;

create type user_role as enum ('user','moderator','admin');
create type circle_type as enum ('mixed','women_only','men_only');
create type circle_status as enum ('forming','accepting','online_phase','season','permanent','paused','closed');
create type member_status as enum ('invited','active','paused','left','removed');
create type response_kind as enum ('text','voice','photo','video');
create type moderation_status as enum ('pending','approved','flagged','removed');
create type meetup_status as enum ('proposed','voting','confirmed','completed','cancelled');
create type report_status as enum ('open','reviewing','actioned','dismissed');

create table app_config (
  key text primary key, value jsonb not null, updated_at timestamptz default now()
);
insert into app_config(key,value) values
 ('time_multiplier','1'), ('ai_monthly_budget_usd','200'), ('reveal_days','{"voice":4,"photo":10,"video":30}');

create or replace function effective_now() returns timestamptz language sql stable as $$
  select now(); -- Replace with offset logic using time_multiplier & a stored dev_epoch for demo mode
$$;

create table cities (
  id uuid primary key default gen_random_uuid(), name text not null, country text not null,
  timezone text not null, is_open boolean default false, pool_target int default 60
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role user_role default 'user',
  first_name text not null,
  date_of_birth date not null,
  city_id uuid references cities,
  languages text[] default '{en}',
  pronouns text,
  avatar_key text,                  -- illustrated avatar id
  photo_path text,                  -- real photo, locked until reveal
  circle_pref circle_type default 'mixed',
  age_pref_range int default 8,
  interests text[] default '{}',
  interest_text text,
  goals text[] default '{}',
  personality jsonb,                -- {o,c,e,a,n}
  values_vec jsonb,                 -- {family,ambition,faith_comfort,adventure,social_energy}
  availability jsonb,               -- {"mon":["eve"],...}
  budget_band text,
  notify_time time default '19:00',
  interest_embedding vector(1024),
  verified boolean default false,
  verified_at timestamptz,
  onboarding_done boolean default false,
  status text default 'active',     -- active|paused|banned
  created_at timestamptz default now()
);
create index on profiles using ivfflat (interest_embedding vector_cosine_ops) with (lists = 100);

create table verifications (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade,
  selfie_path text not null, status text default 'pending', reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz default now()
);

create table match_pool (
  user_id uuid primary key references profiles on delete cascade,
  city_id uuid references cities, joined_at timestamptz default now(), declines int default 0, priority int default 0
);

create table circles (
  id uuid primary key default gen_random_uuid(),
  name text, city_id uuid references cities, type circle_type default 'mixed',
  status circle_status default 'forming',
  started_at timestamptz, video_unlocks_at timestamptz,
  season_starts_on date, vibe jsonb, created_at timestamptz default now()
);

create table circle_members (
  circle_id uuid references circles on delete cascade,
  user_id uuid references profiles on delete cascade,
  status member_status default 'invited',
  joined_at timestamptz, accepted_at timestamptz, paused_until timestamptz,
  why_fit text,                        -- AI-generated, consented data only
  last_active_at timestamptz,
  primary key (circle_id, user_id)
);

create table prompts_bank (
  id uuid primary key default gen_random_uuid(), text text not null, theme text, week int,
  allowed_kinds response_kind[] default '{text,voice,photo}', intensity int default 1, active boolean default true
);

create table daily_prompts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles on delete cascade,
  day_number int not null, host_id uuid references profiles,
  text text not null, source text default 'ai',  -- ai|bank|host
  allowed_kinds response_kind[] default '{text,voice,photo}',
  drops_at timestamptz not null, expires_at timestamptz not null,
  unique (circle_id, day_number)
);

create table responses (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid references daily_prompts on delete cascade,
  circle_id uuid references circles on delete cascade,
  user_id uuid references profiles on delete cascade,
  kind response_kind not null,
  body text, media_path text, duration_sec int, transcript text,
  is_late boolean default false,
  moderation moderation_status default 'pending',
  created_at timestamptz default now(),
  unique (prompt_id, user_id)
);

create table appreciation_notes (
  id uuid primary key default gen_random_uuid(),
  response_id uuid references responses on delete cascade,
  from_user uuid references profiles, to_user uuid references profiles,
  note text check (char_length(note) <= 140), created_at timestamptz default now(),
  unique (response_id, from_user)       -- max one per response
);

create table circle_messages (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles on delete cascade,
  user_id uuid references profiles, kind text default 'text',  -- text|voice|system
  body text, media_path text, reply_to uuid references circle_messages,
  moderation moderation_status default 'pending', created_at timestamptz default now()
);
create index on circle_messages (circle_id, created_at desc);

create table video_sessions (
  id uuid primary key default gen_random_uuid(), circle_id uuid references circles,
  room_name text, started_at timestamptz, ended_at timestamptz, participants jsonb
);

create table seasons (
  id uuid primary key default gen_random_uuid(), circle_id uuid references circles on delete cascade,
  status text default 'voting', starts_on date, week_count int default 8,
  votes jsonb default '{}', created_at timestamptz default now()
);

create table cafes (
  id uuid primary key default gen_random_uuid(), city_id uuid references cities,
  name text not null, address text, lat double precision, lng double precision,
  price_band text, tags text[], is_partner boolean default false, offer text,
  opening_hours jsonb, capacity int default 8, qr_secret text, active boolean default true
);

create table meetups (
  id uuid primary key default gen_random_uuid(), season_id uuid references seasons on delete cascade,
  circle_id uuid references circles, week_no int not null, theme text,
  cafe_id uuid references cafes, options jsonb,      -- [{slot,cafe_id,votes:[user_ids]}]
  scheduled_at timestamptz, status meetup_status default 'proposed',
  activity_deck jsonb, unique (season_id, week_no)
);

create table meetup_rsvps (
  meetup_id uuid references meetups on delete cascade, user_id uuid references profiles,
  response text check (response in ('going','maybe','no')), checked_in_at timestamptz,
  safety_pulse smallint, mood smallint, note text, primary key (meetup_id, user_id)
);

create table trusted_contacts (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade,
  name text, phone text
);

create table blocks (blocker uuid references profiles, blocked uuid references profiles, created_at timestamptz default now(), primary key (blocker, blocked));

create table reports (
  id uuid primary key default gen_random_uuid(), reporter uuid references profiles, target_user uuid references profiles,
  target_type text, target_id uuid, reason text, details text,
  status report_status default 'open', handled_by uuid, resolution text, created_at timestamptz default now()
);

create table moderation_events (
  id uuid primary key default gen_random_uuid(), user_id uuid, content_type text, content_id uuid,
  provider text, categories jsonb, severity smallint, action text, created_at timestamptz default now()
);

create table feedback (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles, circle_id uuid references circles,
  moment text, closeness smallint, would_meet_again jsonb, note text, created_at timestamptz default now()
);

create table circle_health (
  circle_id uuid references circles on delete cascade, day date, score smallint, signals jsonb, primary key (circle_id, day)
);

create table subscriptions (
  user_id uuid primary key references profiles on delete cascade,
  plan text, status text, provider text, current_period_end timestamptz, entitlements jsonb, updated_at timestamptz default now()
);

create table season_passes (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles, season_id uuid references seasons,
  amount_cents int, currency text, provider text, provider_ref text, status text, created_at timestamptz default now()
);

create table device_tokens (user_id uuid references profiles on delete cascade, token text primary key, platform text, updated_at timestamptz default now());

create table notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade,
  type text, title text, body text, data jsonb, send_at timestamptz default now(), sent_at timestamptz, read_at timestamptz
);

create table ai_jobs (
  id uuid primary key default gen_random_uuid(), job_type text, model text, input_tokens int, output_tokens int,
  latency_ms int, cost_usd numeric(10,4), status text, error text, created_at timestamptz default now()
);

create table memory_items (
  id uuid primary key default gen_random_uuid(), circle_id uuid references circles on delete cascade,
  kind text, ref_id uuid, caption text, created_at timestamptz default now()
);
```

### 11.2 Row Level Security (the heart of "hidden until you answer")
```sql
alter table responses enable row level security;

create or replace function is_active_member(c uuid) returns boolean language sql stable security definer as $$
  select exists (select 1 from circle_members m where m.circle_id = c and m.user_id = auth.uid() and m.status in ('active','paused'));
$$;

create or replace function has_answered(p uuid) returns boolean language sql stable security definer as $$
  select exists (select 1 from responses r where r.prompt_id = p and r.user_id = auth.uid());
$$;

-- You can always see your own; you can see others' only if you answered that prompt, are a circle member, and content is approved
create policy responses_select on responses for select using (
  user_id = auth.uid()
  or ( is_active_member(circle_id) and has_answered(prompt_id) and moderation = 'approved'
       and not exists (select 1 from blocks b where (b.blocker = auth.uid() and b.blocked = user_id) or (b.blocker = user_id and b.blocked = auth.uid())) )
);
create policy responses_insert on responses for insert with check (user_id = auth.uid() and is_active_member(circle_id));
```
Additional policy requirements (implement all):
- `profiles`: users read own full row; read **limited columns** of circle-mates via a **view** `circle_member_public` that exposes `first_name`, `avatar_key`, interests, and `photo_path` **only when** `reveal_days.photo` has elapsed for that circle.
- `circle_messages`: select/insert only for active members; no delete except own within 5 minutes (soft delete).
- `storage.objects`: media buckets `responses`, `photos`, `voice`, `selfies` — private; signed URLs only; selfies readable by admin/moderator only; path convention `{circle_id}/{user_id}/{uuid}.ext`.
- `reports`, `moderation_events`, `verifications`, `ai_jobs`: no client read (admins only via Edge Function / dashboards).
- `trusted_contacts`: owner only.
- All writes that trigger side effects (matching, unlock, payments) happen only in Edge Functions with service role.

### 11.3 Scheduled jobs (pg_cron → Edge Functions)
| Job | Schedule | Action |
|-----|----------|--------|
| `matching-run` | weekly (Mon 02:00 city local) | forms circles for each open city |
| `prompt-drop` | every 5 min | creates/dispatches due `daily_prompts` & push |
| `health-check` | hourly | computes circle health, sends nudges, flags ghosts |
| `unlock-video` | every 15 min | sets video available when `video_unlocks_at <= effective_now()` and notifies |
| `meetup-reminders` | every 15 min | T-24h/T-2h push |
| `expire-prompts` | hourly | closes prompts after 48h |
| `cost-guard` | daily | disable AI features if budget exceeded |

---

## 12. API SURFACE (Edge Functions & RPC)

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `rpc/submit_onboarding` | RPC | user | Saves onboarding, triggers embedding job, adds to `match_pool` |
| `fn/embed-profile` | POST | internal | Generates interest embedding |
| `fn/matching-run` | POST | cron/admin | Runs Section 9.1; creates circles, `why_fit`, notifications |
| `rpc/respond_to_circle_invite(circle_id, accept)` | RPC | user | Accept/decline circle |
| `rpc/get_circle_home(circle_id)` | RPC | member | Members (public view), today's prompt, day, unlock status |
| `rpc/get_today_prompt(circle_id)` | RPC | member | Prompt + which members answered (no content) |
| `rpc/submit_response(...)` | RPC | member | Insert answer; computes `is_late`; triggers moderation |
| `fn/moderate-content` | POST | internal | Text/image/transcript moderation; sets `moderation` status |
| `rpc/send_appreciation(response_id, note)` | RPC | member | Enforces one per response |
| `rpc/post_message(...)` | RPC | member | Thread post (pre-moderation fast path) |
| `fn/generate-prompt` | POST | cron | Next-day prompt via bank + AI |
| `fn/livekit-token` | POST | member | Mints token if day-30 gate passed |
| `rpc/season_vote(season_id, vote)` | RPC | member | Votes to start Season |
| `fn/season-concierge` | POST | cron/event | Proposes meetup options |
| `rpc/vote_meetup_option(meetup_id, idx)` | RPC | member | Vote on slot/café |
| `rpc/check_in(meetup_id, qr_token, lat, lng)` | RPC | member | Validates QR + proximity |
| `fn/generate-activity-deck` | POST | cron/event | Creates AI activity deck |
| `rpc/report(target...)` / `rpc/block(user)` | RPC | user | Safety actions |
| `rpc/sos(meetup_id)` | RPC | user | Alerts trusted contacts with location |
| `rpc/pause_membership(days)` / `rpc/leave_circle()` | RPC | member | Graceful exit; triggers backfill logic |
| `fn/revenuecat-webhook`, `fn/stripe-webhook` | POST | provider | Entitlement sync |
| `rpc/delete_account()` | RPC | user | GDPR-style erasure (soft-delete → purge job) |
| `fn/admin-*` | POST | admin | Verification review, report actions, manual match, time machine |

All inputs validated with `zod`. Errors follow `{ code, message, details? }`.

---

## 13. SECURITY, PRIVACY & TRUST

### 13.1 Threat model & mitigations
| Risk | Mitigation |
|------|-----------|
| Fake accounts / catfishing | Phone OTP + selfie liveness + admin spot review; device fingerprint limits; one account per phone |
| Predators / harassment | Women-only circles, public venues only, report/block/exit, AI + human moderation, shadow-ban for repeated flags |
| Minors | 18+ gate, DOB check, selfie age estimation (flag <20 visually for review) |
| Doxxing / off-platform pressure | Block phone/social/URL sharing until Day 10 (client + server checks); warnings |
| Scams (money, crypto) | Keyword/pattern detection, automatic message hold |
| Data breach | RLS everywhere, signed URLs, encryption at rest, secrets only in Edge env, audit log |
| In-person incidents | Check-in, trusted contacts, SOS, venue vetting, post-meetup safety pulse, emergency info card |
| AI misuse / prompt injection | LLM output never executes actions; sanitize user text; system prompts restrict outputs to JSON schemas; moderation of AI-generated content |
| Stalking via location | Never store live location; check-in verifies proximity once, stores boolean only |

### 13.2 Privacy
- GDPR/CCPA-ready: export & delete account, consent logs, data-minimization, retention (media auto-delete 90 days after circle closes unless saved to Memory Book).
- Sensitive attributes (religion, health, orientation) are **never** collected as tags by default.
- Terms, Privacy Policy, Community Guidelines, Meetup Safety Guidelines — draft templates in `docs/legal/` (flag for lawyer review).

### 13.3 Trust & Safety operations
- 24h SLA for high-severity reports in beta; moderator role & queue in Admin console.
- Strike system: warning → 7-day suspension → permanent ban. Appeals flow.

---

## 14. BUSINESS MODEL

### 14.1 Revenue streams
| Stream | Description | Price (indicative; localize per country) |
|--------|-------------|------------------------------------------|
| **Free tier** | Matching, 30-day online phase, group video unlock | $0 (acquisition engine) |
| **Season Pass** (core) | Per-person, 8 weeks: concierge, AI Table Host, café perks, safety features, Memory Book | $29–$59 per season (PKR-localized pricing for Pakistan, e.g. PKR 3,500–6,500) |
| **Circle Plus** (subscription) | Priority matching, extra seasons, advanced preferences, permanent-circle ritual packs, unlimited Memory Book exports | $7.99/mo or $59/yr |
| **Café partnerships** | Commission per cover or flat monthly fee; sponsored "Circle Menu" bundles; featured placement | 8–15% of group spend or $99–$299/mo/location |
| **Corporate / University Circles** (V2) | Onboarding/wellbeing for new hires/students | $15–$30 per seat/season |
| **Sponsored experiences** (V2) | Brands host themed seasons (fitness, books, food) | Custom |
| **Premium add-ons** | Extra Circle seat, "Reunion Season" | $9–$19 |

### 14.2 Unit economics (rough hypotheses — validate)
- Cost per Circle online phase (6 users × 30 days): AI tokens + storage + moderation ≈ $2–$6.
- Group video: LiveKit minutes ≈ $0.5–$2 per Circle for first calls.
- Season cost: support + concierge AI + insurance/safety ≈ $3–$8 per person.
- Gross margin target on Season Pass: >65%.
- Target funnel: 100 signups → 70 verified → 55 matched → 40 reach Day 30 → 28 buy Season Pass.

### 14.3 Payments compliance
- Digital subscriptions (Circle Plus) → **App Store/Google Play billing via RevenueCat**.
- Season Pass funds a **real-world service** (café meetups, concierge): typically allowed through external payment (Stripe) but **verify current Apple/Google policy** before launch; fallback = IAP.
- If launching in Pakistan: Stripe may be unavailable for merchant onboarding — plan local gateway (e.g. Safepay, JazzCash, Easypaisa, bank cards via local aggregator) behind a payment-provider interface (`PaymentProvider` abstraction in code).

### 14.4 Go-to-market
Closed beta in one city (waitlist with referral for early seats), partner with 5–10 cafés, university/coworking ambassadors, "Founding Circle" branding, short-form content showing the reveal moment, PR angle: "anti-social-media that makes real friends."

---

## 15. ROADMAP & RELEASES

| Release | Scope | Timeline (team of 2–3 + Claude Code) |
|---------|-------|--------------------------------------|
| **MVP (closed beta)** | M01–M09, M17-min (P0 list in 6.2), voice+photo, 1 city | 6–8 weeks |
| **Version 1** | Video, group call gate, Season + cafés, AI Table Host, Health/backfill, payments, analytics, Memory Book | +8–10 weeks |
| **Version 2** | Partner portal, referrals, voice room, corporate Circles, web memory book, widgets | +10–12 weeks |
| **Long-term** | Multi-city/country, creator seasons, Circle-to-Circle events, on-device AI | ongoing |

> **Note for the founder:** "Everything in one day" is not realistic for a production-grade, safe social app. The phase plan below is ordered so Claude Code can deliver a **working end-to-end demo (Phases 0–7) as fast as possible**, with the Dev Time Machine and seed data making every flow testable immediately. Safety, payments, and store release (Phases 8–10) need real accounts, legal review, and testing with real people.

---

## 16. CRITICAL EVALUATION

### 16.1 Weaknesses & risks
| Area | Problem | Mitigation |
|------|---------|-----------|
| **Cold start** | Six compatible people per city per cycle is hard early | Launch one city, founding-waitlist progress bar, flexible interest weighting, accept slightly wider age bands |
| **Retention** | Days 8–20 "valley of boredom" | Rotating host, themed weeks, Circle Moments, voice room, health nudges |
| **Group fragility** | One ghost hurts the group | Backfill, minimum-4 rule, pause feature |
| **Conversion to paid** | Why pay $39 after free 30 days? | Free phase builds real attachment; Season Pass framed as "finish what you started"; give first meetup free in launch city |
| **Offline logistics** | Scheduling 6 busy people weekly | AI concierge + availability grid + majority vote + backup café |
| **Safety liability** | Stranger meetups are high-stakes | Verification, public venues, SOS, insurance review, legal counsel |
| **Café economics** | Cafés may not care about 6 covers | Guarantee weekly volume, off-peak slots, dashboards, small perks |
| **Cultural fit** | Mixed-gender meets may be sensitive in some regions | Women-only/men-only circles, family-friendly venues, language support |
| **Platform rules** | Payment & UGC moderation rules for stores | UGC reporting/blocking/moderation built in from MVP, comply with IAP rules |
| **AI trust** | Users may distrust AI matching | Transparent "Why you matched", human review, no scores shown |
| **Technical** | Multi-party RN video quality on weak networks (6 tiles) | LiveKit simulcast, adaptive quality, audio-first fallback, grid limited to 6 |
| **Costs** | AI/video spend per user | Budget guard, caching, model tiering |
| **Legal** | Data protection, age verification, UGC | Policies, DPO-lite process, lawyer review before public launch |

### 16.2 Success metrics (North Star: **"Circles still active at Day 60"**)
- Activation: onboarding completion ≥ 70%; match acceptance ≥ 80%.
- Engagement: daily answer rate ≥ 65%; ≥4/6 members active weekly.
- Retention: Day-30 circle survival ≥ 60%; Season conversion ≥ 35% of Day-30 circles.
- Offline: attendance ≥ 75% per meetup; "would meet again" ≥ 80%.
- Trust: reports per 1,000 users < 5; safety pulse ≥ 4.5/5.
- Business: CAC payback < 4 months; gross margin > 65%.

---

## 17. DEVELOPMENT PHASES FOR CLAUDE CODE (EXECUTE IN ORDER)

> After each phase: update `PROGRESS.md`, run checks, commit. Each task should be completed fully — no placeholders in shipped screens.

### PHASE 0 — Foundation (setup & design system)
**Tasks**
1. `npx create-expo-app circlesync --template` (TypeScript, Expo Router). Install: `@supabase/supabase-js`, `expo-secure-store`, `@tanstack/react-query`, `zustand`, `zod`, `react-native-reanimated`, `moti`, `lottie-react-native`, `expo-linear-gradient`, `expo-haptics`, `expo-notifications`, `expo-image`, `expo-av`, `expo-image-picker`, `expo-image-manipulator`, `expo-location`, `expo-camera`, `i18next`, `react-i18next`, `expo-localization`, `lucide-react-native`, `react-native-svg`, `@expo/vector-icons`, `react-hook-form`, `@hookform/resolvers`, `libphonenumber-js`, `@react-native-community/datetimepicker`, `react-native-keyboard-controller`, `react-native-safe-area-context`, `@gorhom/bottom-sheet`, `expo-local-authentication`, `@shopify/flash-list`, `date-fns`, `date-fns-tz`.
2. Implement theme tokens (Section 8), fonts, global `ThemeProvider`, `i18n` (en/ur with RTL toggle).
3. Build the full component library from Section 8.10 (including `Icon` wrapper, `FormField`, `PasswordInput` with Eye/EyeOff toggle, `PhoneInput`, `OTPInput`, `SelectField`, `DatePickerField`, `Toast`, `BottomSheet`, `EmptyState`, `Skeleton`) and a hidden `/dev/ui-kit` screen showing every component in every state. Implement the v2 color tokens exactly as in Section 8.1.
4. Set up Supabase local (`supabase init`), `.env.example`, `lib/supabase.ts`, `lib/time.ts` (effective now), ESLint/Prettier/Jest, Husky pre-commit, GitHub Actions (typecheck, lint, test).
5. Create docs: `PROGRESS.md`, `DECISIONS.md`.
**Acceptance:** app boots on iOS+Android with themed splash + UI kit showcase (all components, all states, Section 8.12 checklist passes); CI green.

### PHASE 1 — Database & backend baseline
**Tasks**
1. Write migrations from Section 11 (all tables, enums, RLS, functions, storage buckets & policies).
2. Generate TS types (`supabase gen types`).
3. Write `supabase/seed.sql` (cities, 150 prompts, 12 cafés, interests catalog) and `scripts/seed-demo.ts` (40 users, 6 circles, 10 days of answers).
4. SQL/pgTAP or integration tests proving RLS: user **cannot** read others' answers before answering; blocked users invisible; non-members blocked; photo hidden before Day 10.
5. Admin RPCs: `admin_set_time_multiplier`, `admin_run_matching`.
**Acceptance:** all RLS tests pass; demo seed produces a working circle in local DB.

### PHASE 2 — Auth, verification, onboarding, profile (M01, M02)
**Tasks**
1. Auth screens exactly per Section 8.11: welcome, sign up (email + password with checklist, strength meter, confirm field), log in (eye toggle, forgot password), phone OTP, Apple/Google, forgot/reset password, age gate, terms consent (store consent timestamp). Use only `FormField`-based inputs with realistic placeholders from Section 8.7; validation with zod (Section 8.8).
2. Selfie capture + upload to private bucket; `verifications` row; show "under review" state; admin RPC to approve (temporary dev auto-approve flag).
3. Onboarding wizard (Section 5.1-B) with progress bar, autosave per step, resume support.
4. Profile screen: avatar picker (12 illustrated avatars — SVG, pink-themed), reveal-stage preview ("what your Circle sees now / Day 10 / Day 30"), settings (language, notifications, quiet hours).
5. `submit_onboarding` RPC + `embed-profile` Edge Function (mock embedding fallback if no API key).
**Acceptance:** new user can sign up with email+password (and phone OTP), toggle password visibility, recover a forgotten password, verify (dev), complete onboarding, and land on "You're in the pool" screen; all forms pass the Section 8.12 checklist.

### PHASE 3 — Matching & Circle formation (M03, M04)
**Tasks**
1. Implement Section 9.1 in `supabase/functions/matching-run` (pure TS module `matching/` with unit tests; deterministic with seed).
2. `scripts/simulate-matching.ts` to print group scores for the 40 demo users.
3. Circle invite flow: push + in-app "Meet your Circle" reveal animation, accept/decline (48h), backfill when <5 accept.
4. Circle Home screen with six seats, day counter, Day-30 unlock ring.
5. "Why you fit" generation (Claude, JSON-schema output, fallback template).
6. Founding-waitlist progress UI when pool is small.
**Acceptance:** admin triggers matching → 6 users receive invites → accept → circle becomes `online_phase` with `started_at` and `video_unlocks_at = started_at + 30 days`.

### PHASE 4 — Daily ritual & reveal engine (M05, M06)
**Tasks**
1. `prompt-drop` cron + `generate-prompt` (bank + AI personalization + host selection rotation).
2. Today screen: prompt card, composer with text/voice (record ≤60s, waveform, playback)/photo (compress to ≤1600px), draft autosave.
3. Submit → server-side RLS unlock → reveal carousel animation + haptics.
4. Locked cards for unanswered members (no content leakage — verify via network inspection test).
5. Slow-reveal rules: avatar-only until Day 4 (voice allowed), photos from Day 10, video answers from Day 20.
6. Late-answer handling (quiet "late" tag), 48h expiry.
7. Rotating Host UI (host picks, edits AI suggestion, or swaps).
**Acceptance:** with Time Machine, a full 10-day simulation works across 6 demo users with correct locking/unlocking.

### PHASE 5 — Thread, appreciation, notifications (M07, M08)
**Tasks**
1. Circle Thread with realtime messages (FlashList, optimistic send, reply-to, system messages).
2. Appreciation Notes sheet (1 per response, ≤140 chars; inbox view "Notes for you").
3. Push notification pipeline (device token registration, `notifications` table, dispatcher function, categories, quiet hours, batching for "someone answered").
4. Settings: per-category toggles.
**Acceptance:** two simulators chat in realtime; pushes arrive for prompt drop and circle events.

### PHASE 6 — Safety & moderation (M09, M17-min)
**Tasks**
1. Report/Block/Leave/Pause flows with confirm sheets; blocked users vanish from each other's views.
2. `moderate-content` function (text/image/transcript) + status handling (hidden until approved when high-risk; fast-path approve for low-risk).
3. Contact-info blocker (client + server) until Day 10.
4. Safety Center: trusted contacts, safety tips, emergency numbers by country.
5. Minimal Admin: protected web route or Supabase-based admin screens for verification queue, reports queue, matching trigger, time machine, user ban.
**Acceptance:** flagged content disappears and appears in admin queue; blocking works bidirectionally; admin can resolve a report.

### PHASE 7 — Circle health, video, Season & meetups (M10–M14)
**Tasks**
1. `health-check` cron: computes circle_health, nudges, ghost handling, backfill seats (until Day 10), min-4 rule.
2. LiveKit integration: `livekit-token` function with Day-30 gate; Video Room (6-tile grid, mute/camera/switch, AI icebreaker drawer, reconnect handling); Day 25 countdown + audio mini-calls.
3. Season Vote flow + `seasons` creation.
4. Café directory (map + list), `season-concierge` proposing 3 slot/café options based on availability; voting UI; confirmation + reminders.
5. QR + geofence check-in; post-meetup reflection + safety pulse.
6. AI Table Host: `generate-activity-deck` + deck UI with intensity dial and card swiping.
7. SOS button wired to trusted contacts (SMS/Push via function; store no live location).
**Acceptance:** with Time Machine, Day-30 video room opens; a full 8-week season can be simulated with check-ins and decks.

### PHASE 8 — Payments & monetization (M15)
**Tasks**
1. `PaymentProvider` abstraction; RevenueCat integration for Circle Plus; Stripe (or local gateway) for Season Pass via hosted checkout; entitlement sync via webhooks (`subscriptions`, `season_passes`).
2. Paywall screens (pink design), restore purchases, pricing by country config table.
3. Feature gates (priority matching, extra seasons) using entitlements.
4. Café partner `offer` display on meetup cards.
**Acceptance:** sandbox purchases unlock entitlements; unpaid users see Season paywall after vote.

### PHASE 9 — Memory Book, permanent circle, analytics, polish (M16, M18)
**Tasks**
1. Memory Book auto-generation (best-of answers via consenting reactions, meetup photos with consent, inside jokes) and share-to-circle export (image/PDF).
2. Graduation flow + permanent circle vote + monthly Ritual Pack function.
3. PostHog events (list in `docs/analytics.md`), funnels, feature flags; Sentry.
4. Performance pass, empty/error/offline states, accessibility audit, haptics, Lottie polish, app icon + splash in brand pink.
5. Localization complete for `en` + `ur` (RTL verified).
**Acceptance:** Lighthouse-style checklist in `docs/QA.md` completed; no P0/P1 bugs.

### PHASE 10 — Beta release
**Tasks**
1. EAS build profiles (dev/preview/production), OTA update channel, store metadata (screenshots from demo mode), privacy nutrition labels / data safety forms, UGC compliance notes.
2. Security review checklist (RLS audit, storage policy audit, rate limits, secrets scan).
3. Load test (k6 script) for matching + realtime; backup/restore doc.
4. Write `docs/RUNBOOK.md` (incidents, moderation SLAs, cron failures) and `docs/LAUNCH_CHECKLIST.md`.
**Acceptance:** TestFlight + Play Internal builds distributed to beta testers.

---

## 18. ANALYTICS EVENTS (minimum set)
`signup_started`, `otp_verified`, `selfie_submitted`, `onboarding_step_completed{step}`, `onboarding_completed`, `pool_joined`, `circle_invite_viewed`, `circle_accepted`, `prompt_viewed`, `response_submitted{kind,is_late}`, `reveal_viewed`, `appreciation_sent`, `thread_message_sent`, `nudge_received`, `circle_paused`, `report_submitted`, `video_unlocked`, `video_joined`, `season_vote_cast`, `season_paywall_viewed`, `season_purchased`, `meetup_voted`, `meetup_checkin`, `meetup_reflection_submitted`, `permanent_vote_cast`.

---

## 19. QA & TEST PLAN
- **Unit:** matching scores, group formation constraints, reveal rules, day/time gates, contact-info detector, health scoring.
- **Integration (Supabase local):** RLS suite, cron job functions, webhooks.
- **E2E (Maestro or Detox):** onboarding → accept circle → answer → reveal → chat → report/block → Day-30 video (Time Machine).
- **UI/Form tests (Jest + React Native Testing Library):** password toggle changes `secureTextEntry` and a11y label, validation messages, OTP paste/auto-advance, keyboard return-key chain, disabled/loading button states.
- **Manual:** low-bandwidth video, Urdu RTL, dark-mode contrast, screen-reader pass, background/foreground push behavior, kill-app resume.
- **Security:** attempt direct API reads of locked answers with a valid JWT (must fail), storage URL guessing, privilege escalation on admin functions.

---

## 20. APPENDIX

### 20.1 Interest catalog (seed; ~80 tags)
Fitness & Outdoors (hiking, gym, running, cycling, cricket, football, yoga) · Food (street food, baking, specialty coffee, trying new restaurants) · Creative (photography, drawing, writing, music, film, calligraphy) · Tech & Learning (coding, startups, AI, reading, languages) · Games & Fun (board games, video games, anime, quizzes) · Lifestyle (travel, fashion, thrifting, gardening, volunteering, pets) · Culture (poetry, history, theatre, art galleries).

### 20.2 Personality questions (10, 5-point agree scale; Big-Five short form)
1. I enjoy being the center of attention. (E) 2. I prefer a quiet evening over a party. (E−) 3. I try new things even if unfamiliar. (O) 4. I like routine and plans. (C) 5. I notice when others feel left out. (A) 6. I speak up in group disagreements. (A−/E) 7. I get stressed easily. (N) 8. I enjoy deep conversations over small talk. (O) 9. I often follow through on commitments. (C) 10. I recharge best alone. (E−).

### 20.3 Values questions (5)
Family closeness · Career ambition · Comfort level discussing faith/culture (0–4, **no religion categories stored**) · Adventure vs stability · Social energy (small circle vs wide network).

### 20.4 Sample daily prompts (seed 150 in `seed.sql`; examples by week)
**Week 1 — Light & Lovely**
1. What's a tiny thing that made you smile this week? (text/photo)
2. Send a 20-second voice note: what's your go-to comfort food and why?
3. Show us your current favorite spot in your home (photo).
4. This-or-that: mountains or sea, chai or coffee, planner or spontaneous?
5. What song would you put on the Circle's playlist?
**Week 2 — Stories & Moments**
6. A moment you were proud of, however small.
7. Voice note: tell us about a trip or day out you'll never forget.
8. What's something you taught yourself recently?
9. Describe your perfect lazy Sunday in 3 sentences.
10. A childhood memory that still makes you laugh.
**Week 3 — Values & Dreams**
11. Something you're quietly working toward.
12. What does a good friend do for you?
13. A small risk you took that paid off.
14. If you had a free month, what would you do?
15. What makes you feel most like yourself?
**Week 4 — Real Talk & Anticipation**
16. What are you nervous or excited about for meeting us?
17. A lesson you wish you'd learned earlier.
18. What do you hope this Circle becomes?
19. Voice note: one thing you appreciate about this Circle so far.
20. Plan our first café order — what would each of us get?

### 20.5 AI prompt contracts (JSON-only outputs)
- **why_fit:** input = member A (shared fields only) + other members' shared interests → output `{ "why_fit": "string ≤ 140 chars, warm, specific, no sensitive inference" }`.
- **next_prompt:** input = circle themes, last 3 prompts, week number → `{ "text": "...", "allowed_kinds": ["text","voice","photo"], "intensity": 1-3 }`.
- **activity_deck:** input = week theme, intensity, anonymized highlights → `{ "cards": [{ "type":"icebreaker|game|reflection|challenge", "title":"", "body":"", "duration_min": n }] }`.
- **moderation_triage:** input = content + context → `{ "severity": 0-3, "categories": [], "action": "allow|hold|remove|escalate" }`.
All system prompts must: refuse sensitive-attribute inference, avoid medical/legal advice, keep a warm, non-cringe tone, and output valid JSON only.

### 20.6 Brand voice
Warm, grounded, a little playful. Never "hustle", never "swipe". Microcopy examples: "Your Circle is waiting" · "Answer to unlock 💗" · "Take your time — we'll save your seat."

### 20.7 Glossary
**Circle** = group of 6 · **Season** = 8-week offline program · **Reveal** = unlocking others' answers · **Host** = member who picks the day's prompt · **Backfill** = replacing a departed member early on · **Ritual Pack** = monthly AI suggestions for permanent circles.

---

**END OF DOCUMENT — Begin with Phase 0 and keep `PROGRESS.md` updated.**
