# QA checklist

## Automated
`npm run typecheck && npm run lint && npm test && npm run check:secrets`

Against the cloud project (creates and removes its own `demo_` users): `npm run test:rls`, `test:flow`, `test:circle`, `test:days`, `test:thread`, `test:safety`, `test:season`, `test:privacy`, plus `npm run db:drift` and `npm run audit:security`.

## Manual, on a real device
**None of these have been run: no device or emulator was available while building.**

- [ ] Sign up, onboarding, selfie, Circle invite and reveal
- [ ] Password fields: eye toggle, strength meter, keyboard "next" chain
- [ ] Answer a question (text, voice, photo); reveal animation and haptics
- [ ] Chat between two devices, including a voice note
- [ ] Appreciation note arrives in "Notes for you"
- [ ] Report, block, pause, step away
- [ ] Time Machine to Day 30: group room opens
- [ ] Season vote, paywall (sandbox), meetup vote, check-in, reflection
- [ ] Memory Book: consent on/off, joke, photo, delete, share PDF
- [ ] Permanent vote and Ritual Pack after a finished Season
- [ ] Each language: switch and check clipped text; in Arabic also check the mirrored layout and fonts
- [ ] Airplane mode on every tab: offline state or cached content with banner
- [ ] Screen reader (TalkBack and VoiceOver) pass; largest system font
- [ ] Contrast check of muted text on cards
- [ ] Push: foreground, background, app killed; tapping opens the right screen
- [ ] Kill and reopen mid-onboarding: resumes at the same step
- [ ] Low-bandwidth network
- [ ] New icon and splash on iOS and Android

## Security
- [ ] Locked answers cannot be read with a valid member token (`test:rls`)
- [ ] Storage URLs cannot be guessed or listed by non-members
- [ ] Non-staff cannot call `admin_*` functions
