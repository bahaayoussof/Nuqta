# Quickstart: Offline-First Verification (004)

Validation guide only. Every step that installs, builds, runs the emulator, or touches DEV is a
gated task needing explicit user approval (tasks.md marks them **[GATED]**).

## 1. Prerequisites

- Spec D1–D6 approved; constitution amended (D6); ADR for `expo-sqlite` accepted.
- `npx expo install expo-sqlite` done **[GATED]**; dev client rebuilt (`npx expo run:android`)
  **[GATED]** — revert the `package.json` script rewrite afterwards (cerebrum).
- Migration `0008_sync_versioning.sql` applied to DEV **[GATED]**.
- Emulator `Nuqta_API_34` (see memory: android-emulator-launch), Metro in watch mode.
- Test users A and B from `.env.test.local` (never echoed).

## 2. Automated checks

```text
npm run typecheck
npm run lint
npm test                      # local store, sync engine, fakes, i18n parity
npm run test:integration      # [GATED] live G1–G8, G10 (T053), G11–G17 (T065) (+ existing suites)
```

Expected: all pass; testing-plan.md A1–A12 suites present and green.

## 3. Offline walkthrough (device) [GATED]

1. Fresh install, online, sign in as A → "preparing your data" → Persons/Occasions show server data.
2. Airplane mode on. Force-stop, relaunch → app opens to tabs (no session-check error), data visible.
3. Add a person, edit an occasion, archive another occasion → each visible at once, pending marker,
   indicator `offlinePending` with n = 3.
4. Force-stop, relaunch (still offline) → all 3 changes present, still pending.
5. **Foreground-only check (Q5)**: with changes pending, force-stop the app (or send it to the
   background), turn airplane mode off, wait 2 min → DEV shows none of the changes (nothing syncs
   while closed). Tap the pending indicator first to confirm `foregroundOnlyInfo` copy is shown.
5a. Open the app (online, foreground) → within 10 s indicator goes `syncing` → hidden; markers gone.
6. DEV check (read-only select via MCP, own rows of A): 1 new person row (id = device id), occasion
   edited (version +1), archived occasion archived once; no duplicates.
7. Repeat 2–5 in English (temporary `appLanguage='en'`, revert after) and verify LTR copy.

## 4. Fault scenarios (device) [GATED]

| # | Do | Expect |
|---|---|---|
| F1 | Online, start a save, force-stop during the sync spinner | Reopen → op resent; DEV shows one effect |
| F2 | Make a change offline; on DEV (as test admin, approved) bump the same record via another signed-in session | Reconnect → `attention` 1, conflict view shows both values; Keep mine → DEV has mine; repeat with Use saved |
| F3 | Archive the record from a second session, edit offline on device | Reconnect → `archivedRemotely`, only Discard |
| F4 | Sign in as A, go offline, make a change; revoke A's sessions server-side | Reconnect → indicator `sign_in_required`; A's data stays visible and editable, new edits queue, nothing reaches DEV; sign in as A → all changes sync. Variant: sign in as B instead → only B's data; A's ops never reach DEV under B |
| F5 | With unsynchronized changes tap Sign out | D2 dialog with the total count; Cancel keeps; Sign out and keep → Welcome with locked-data notice, A signs in again → A's data back, changes sync; Sign out anyway → second confirm → Welcome; sign in as B → no A data. Variant with zero unsynchronized changes: keep/remove dialog appears (never a silent removal); Sign out and keep → notice, A's data back on re-sign-in; Remove from this device and sign out → Welcome, no notice |
| F6 | Kill app during "preparing your data" | Reopen → preparing again (online) / needs-connection (offline); never partial lists |
| F7 | Conflict with different fields: device edits phone, then relationship (two edits) offline; second session edits notes | Reconnect → conflict; Keep mine → DEV has device's phone + relationship **and** second session's notes. Variant: second session edits notes again between the re-read and the write → second conflict; Keep mine again → the newest notes survive |
| F8 | Release build check | Generated release manifest has `debuggable` false; DB files listed as excluded in backup + device-transfer rules |
| F9 | Start Delete and sign out with pending changes; force-stop right after the second confirmation | Reopen → Welcome (signed out); sign in as A → only server data, the deleted changes never appear or reach DEV |
| F10 | Sign-out with one blocked change; tap Sync now | Dialog returns with the remaining count; nothing deleted |
| F11 | Edit-then-undo: offline, change a person's phone and save, change it back and save; second session changes the phone and notes | Reconnect → conflict; Keep mine → DEV phone = second session's value, notes = second session's value, no other field changed; record shows `synced` |
| F12 | F4 variant done (B signed in), then B signs out | Welcome shows `welcome.lockedDataNotice` (Arabic + English); no name/email/count/record visible; sign in as A → notice gone, A's data back and syncing |
| F13 | Disposable test user with pending changes: confirm account deletion, cut the network right after the tap (airplane mode) | Indicator `deletion.pending`, data still usable; reconnect → Retry → account deleted on DEV (read-only check) → keep/remove dialog; Keep → `deletion.localOnly`, data usable, never syncs; Remove → second confirmation → data gone, Welcome; pending changes never reached DEV |
| F14 | Disposable test user: confirm deletion, force-stop the app immediately | Relaunch online → app usable, outcome reconciled; deleted → keep/remove dialog; not deleted → data unchanged, sync resumes, `deletion.notCompleted` |
| F16 | A current with pending changes and a rejected session; sign in as B; on B's account screen open "Saved data from other accounts" | No keep/remove question at sign-in; one entry "inactive since {date}", no A identity/content; Remove → confirmation → entry gone; B's data and sync unchanged. Variant: force-stop right after confirming → relaunch: removal completed, B unchanged |
| F15 | Delete a disposable test user from another session (Supabase Auth admin, approved) while the app holds its data | Next server contact → `sign_in_required`; data usable and intact, never auto-deleted (RB-1b current behavior) |

## Known limitations to state in release notes

Foreground-only sync (Q5), one active device per account (D1), OS-level protection only (D4),
session storage unchanged (S7), local use continues after a revoked session or a deleted account
(ADR-026; device lock is the protection), data of an account deleted elsewhere stays usable with
sync paused and is removable by sign-out or, once inactive, by "Remove saved data from another
account" (RB-1b — **the final release is blocked until A12 #9 and F15 pass**), inactive data of a
previous account stays on the device until its account signs in again or the user removes it from
the account screen (OQ-2, resolved at planning level), stores whose device-state index is lost are
detected only as unverified files (IR-1, `expo-file-system` approach decided at planning level,
T068 gated, unverified) and cannot be opened or removed until their own account signs in again.
RET-1 (deletion-record retention) open, not release-blocking.

## 5. Recovery procedures

- **Inspect sync log (debug build)**: `adb exec-out run-as com.nuqta.app cat files/SQLite/nuqta-<id>.db > <scratch>/s.db`
  (path **verify** on device), then `python -I` sqlite3 `select * from sync_log order by id desc
  limit 50` and `select seq, op_id, entity, kind, state, last_error, attempts from outbox` —
  never select record tables or `payload` when sharing output (personal data).
- **Stuck blocked op**: user resolves from Needs Attention (edit / keep mine / use saved /
  discard). No support-side deletion path exists by design.
- **Force re-pull**: background → foreground while online with an empty outbox.
- **Rebuild from server**: offered on `upgrade_failed` only when the outbox is empty; deletes and
  re-initializes the account file.
- **Migration failure in the field**: ship a fixed migration; the old file is untouched, so the
  next app version upgrades it.
