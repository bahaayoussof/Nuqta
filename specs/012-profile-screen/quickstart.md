# Quickstart: validating 012 Profile and Account Screen

## Prerequisites

1. **Supabase DEV auth settings.** These are the owner's to change, in the dashboard under
   Authentication. The agent may read them and record what it finds, and must never modify them
   (owner 2026-12-10).
   - "Secure email change": **ON** (FR-015, R7).
   - "Require current password when updating": **ON** (FR-020, R8).
   - "Secure password change" (reauthentication): **OFF** (R8).
2. **Two DEV test accounts**: one email/password account with a mailbox you can open, and one
   Google account. A third mailbox to receive the new email.
3. **Phone**: the DEBUG build against Metro (cerebrum: `adb install -r app-debug.apk`,
   `adb reverse tcp:8081 tcp:8085`).

## Automated

```powershell
npx tsc --noEmit
npx eslint .
npx jest
```

Expected: everything passes, including the new tests:

| Area | What is covered |
|---|---|
| Unit | `signInMethods` / `editCapabilities`, `isolateLtr`, name / email / password schemas, repository error mapping |
| Integration | the Account screen layout per sign-in method; the name, email and password routes (success, validation, offline, provider errors); delete and sign-out flows unchanged |
| Completeness (011) | the 011 completeness test passes for the new keys |

## Phone checks

Use the design references in `design/` side by side.

| # | Check | Expected | Spec |
|---|---|---|---|
| P1 | Open Account in ar-dark, ar-light, en-dark, en-light (email account) | Layout as the references, except: no camera badge, no gap above the actions, and (PR 1) no email pencil | FR-001–FR-008, SC-001 |
| P2 | Same on a Google account | Email locked with reason, no pencil; password locked with reason, no chip; «حساب Google» in order | FR-006, FR-014, FR-021 |
| P3 | Largest system font | Content scrolls; actions stay pinned and visible | FR-007 |
| P4 | Email with a long local part, in Arabic | Reads left to right, sits on the right edge in the card, centred in the hero | FR-005 |
| P5 | Edit the name | Shows at once on the Account screen and Home; kept after a restart and offline | US2 |
| P6 | Change the password (wrong current, same, weak, success) | Inline errors; on success the user stays signed in; afterwards the new password works and the old one fails | US3, SC-004 |
| P7 | Change the email | Caveat visible before submit; pending shown; one link opened → nothing changes; both opened → new email on the next screen load, old one refused | US4, SC-005 |
| P8 | Airplane mode, try each edit | "Needs connection", nothing changes | FR-028 |
| P9 | Sign out and delete account from the new footer | Flows and dialogs exactly as before | US6, FR-029 |
| P10 | Switch language and appearance with the screen open | Restyles in place | FR-008 |
