---

description: "Task list for 007 Local Store Safety"
---

# Tasks: Local Store Safety

**Input**: Design documents from `specs/007-store-safety/` — [plan.md](plan.md), [spec.md](spec.md),
[research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)
([store-api](contracts/store-api.md), [ui-screens](contracts/ui-screens.md)),
[quickstart.md](quickstart.md), [governance-drafts.md](governance-drafts.md)

**Status**: Approved 2026-12-03 by the user (decisions carried over from 005 as recorded). U8 approved
2026-12-03 (T072 still [GATED]). Implementation authorized 2026-12-03 for Phases 1–2 only: T003, T007,
T008, T009, T010, T011, T076, T012, T013, T014, T015, T016 (touch edits included). T001-007 and all
[GATED] tasks remain unauthorized.

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

**Tests**: Requested (Constitution VII). Test tasks precede the implementation they cover and must
fail first. Each quickstart §1 row is covered by at least one test task; existing 004 suites are
re-run unchanged, except the sanctioned edit in T010 (`storeFiles.test.ts` moved to the file-level
path, `deleteDb.test.ts` replaced by `dbFiles.test.ts`).

**Gates**:

- **Implementation authorization**: explicit user request before any task; the branch
  `feature/007-store-safety` is created/switched only on the user's explicit request.
- **(touch N)**: task edits an existing module listed in plan §Touches (items 1, 3, 4, 8). Each needs
  the user's implementation approval.
- **[GATED]**: needs its own separate explicit request each time — governance application, builds,
  emulator/device actions.
- **Phase gate**: every phase ends with `npm test` green, the 004 baseline included (565 passed,
  adjusted by the sanctioned test edit: minus the cases of the deleted `deleteDb.test.ts` plus its
  replacement `dbFiles.test.ts` cases, every other 004 case unchanged). T063-007 records the result
  as baseline **B007** for 005.
- No dependency is installed by any task. No Git write by any task.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- Paths are repository-relative

---

## Phase 1: Setup

- [X] T001-007 [GATED: separate explicit authorization; ADR-027 text must be approved first] Apply [governance-drafts.md](governance-drafts.md) §2–§4 verbatim: ADR-027 (local store safety) to `specs/decisions.md` (status `Accepted` only if the user approved the text when authorizing this task, else `Proposed`), §3 to `specs/architecture.md`, §4 to `specs/security.md`. §1: no constitution change — **2026-12-03**: user approved the ADR-027 text and authorized this task; §2 appended to `specs/decisions.md` as ADR-027 (Accepted), §3 added under `specs/architecture.md` §Rules, §4 added to `specs/security.md` §Local data on the device; draft text unchanged.
- [X] T003 [P] Create `tests/helpers/walFixtures.ts`: build real `node:sqlite` WAL stores (`wal_autocheckpoint = 0`, files copied while the writer is open) for the quickstart §1 detection base fixture (main `user_version = 2`, WAL commit A = 3, commit B = 4); byte-edit helpers on copies (truncate, flip a frame checksum, edit a frame salt, cut a commit frame, corrupt the WAL header fields of case W11, `RESTART` checkpoint stale-salt tail W10, 0-byte/non-empty `-journal`); `sha256Files(fileName)` over main, `-wal`, `-journal`, `-shm` (absence recorded); `oracleVersion(copyPath)` = real SQLite opens a **copy** and returns `PRAGMA user_version`. Also add `tests/helpers/nodeFsExpoFileSystem.ts`: a node-fs-backed `expo-file-system` mock (`File`, `Directory`, `Paths`: exists, bytes, delete) over the real fixture files, used by T007, T008 and T011.

**Checkpoint**: helpers ready; no product code changed.

---

## Phase 2: Store safety — detection, file-level removal and safe guard states (regression gate for 004)

Detection (T012) and the states that handle it (T013–T016) land in the same phase, so no build
containing T012 can exist without the update-required / unreadable handling and without the
rebuild block.
- [X] T007 [P] Tests (fail first) in `tests/unit/local/schemaVersion.test.ts` for `schemaVersionFromBytes` and `readSchemaVersion` (expo-file-system over the real T003 fixture files): cases W1–W12, J1–J4 and every remaining row of the quickstart §1 schema-detection table (`-wal`/`-shm` without main, truncated/bad-magic/invalid-page-size main, 0-byte main + non-empty `-wal`, 0-byte main alone → `{ version: 0 }`, main + `-shm` only, no file → `absent`, injected read/existence error → `unreadable`); every case returning a version cross-checked by `oracleVersion` on a copy (W12: parser ≠ oracle fails the test); expo-sqlite mock asserts zero calls; `sha256Files` identical before/after every case
- [X] T008 [P] Tests (fail first) in `tests/unit/local/dbFiles.test.ts` (replaces `tests/unit/local/deleteDb.test.ts`): `deleteDbFiles` removes `-wal`, `-journal`, `-shm`, main; any subset missing → succeeds (repeatable); a surviving file → throws `LocalStoreError('io')`; expo-sqlite mock asserts zero calls
- [X] T009 Implement `src/services/local/dbFiles.ts` per [store-api](contracts/store-api.md) §Local files and research R1 table C1–C9: `schemaVersionFromBytes(files)` (pure, never throws; `absent` only when no file exists; any `-journal`, any sidecar without main, invalid/unverifiable WAL header → `unreadable`; WAL frames by SQLite's documented rules — stop at the first incomplete / salt-mismatched / checksum-mismatched frame, version = last valid commit before it, else main header), `readSchemaVersion(fileName)` (existence of four paths + bytes of main and `-wal` via `expo-file-system`, dir `new Directory(Paths.document, 'SQLite')`; any error → `unreadable`; writes nothing, opens no SQLite), `deleteDbFiles(fileName)`; `// ponytail:` comment for the whole-WAL read ceiling (depends T003, T007, T008)
- [X] T010 (touch 1) Replace removal: in `src/services/local/db.ts` delete `deleteDb` and add `'newer_schema' | 'unreadable'` to `LocalStoreErrorCategory`; in `src/services/local/accountStore.ts` `finishRemoval` calls `deleteDbFiles` (sequence, marker, sign-out and index steps unchanged); update `tests/unit/local/storeFiles.test.ts` to the file-level path; delete `tests/unit/local/deleteDb.test.ts`; re-run `sign-out.test.ts`, `inactive-removal.test.ts`, `auth-expiry.test.ts`, `init-recovery.test.ts` unchanged → green (FR-025l)
- [X] T011 Tests (fail first) in `tests/integration/sync/newer-schema.test.ts` (store level): newer version in the main file and newer version only in a committed WAL frame → `openAccountStore` throws `LocalStoreError('newer_schema')`, files byte-identical, 0 requests; `countQueuedOps` → `null`; `inactiveStoreReadable` → `false`; `reconcilePendingDeletions` skips the inactive newer store unopened; J5: `-journal` store → `LocalStoreError('unreadable')` / `null` / skipped; removal of a newer store as current (`removeAccountStore`) and inactive (`removeInactiveStore`) → all four files gone, database never opened (expo-sqlite zero calls on that file), other account's files/index entries byte-identical; interrupted removal → `completePendingRemovals` completes it at next start without opening it (SC-011, SC-012 store level)
- [X] T076 (touch 1) Add `export const SCHEMA_VERSION = migrations.length` to `src/services/local/schema.ts` (= 1; no migration added) for T012's comparison; 005's migration 2 raises it to 2 with no further change (before T012)
- [X] T012 (touch 1) Implement detection in `src/services/local/accountStore.ts` per [data-model](data-model.md) §"Schema version detection": `openAccountStore` runs `readSchemaVersion` before `openDb` when no handle is open (`unreadable` → throw `unreadable`; version > `SCHEMA_VERSION` → throw `newer_schema`; files untouched); `countQueuedOps` returns `null` unless the version is proven ≤ `SCHEMA_VERSION`; new `inactiveStoreReadable(userId)`; inactive deletion-status checks skip stores that are not readable (FR-025f, FR-025k)
- [X] T013 [P] Tests (fail first) in new `tests/unit/auth/openLocally.test.ts` (U3): offline (no session, network error) with a newer / unreadable current store → `blockedStore` state, guard shows update-required / unreadable, not Welcome; offline with a supported store → unchanged 004 local-mode result; online paths unchanged
- [X] T014 [P] Tests (fail first) in `tests/integration/sync/unreadable-store.test.ts` (FR-025k) and UI cases added to `tests/integration/sync/newer-schema.test.ts` (FR-025g, SC-011): update-required state reachable actions = Sign out only (no retry-upgrade, rebuild, reset); Sign out → Keep (files untouched) / Remove → `unreadable.confirmBody` (Continue/Cancel, Cancel default) → `unreadable.finalBody` (`finalConfirm`/Cancel) → file-level removal only after both; unreadable → `init.upgradeFailed` + `init.retry` + `unreadable.remove`, never `init.rebuild`; J6 Retry re-detects (still unreadable, then opens after the journal is removed externally); J7 removal of a journal store deletes all four files unopened; rebuild offered only after detection proves version ≤ `SCHEMA_VERSION` and the queue reads empty (a `newer_schema` / `unreadable` error never reaches the existing rebuild action); `OtherAccountData` shows the unknown-count confirmation for a non-readable inactive store
- [X] T015 (touch 3) Implement in `src/services/auth/authRepository.ts` `openLocally` reporting `update_required` / `unreadable` offline instead of falling back to sign-in (research R11) (depends T012, T013)
- [X] T016 (touch 4) Implement guard states and removal flows: `src/features/sync/useAccountStore.ts` + `src/app/(app)/_layout.tsx` (update-required screen, unreadable recovery screen per spec §Copy (flow rules); the existing `upgrade_failed` recovery keeps rebuild only for a store whose version is proven supported with an empty queue), `src/features/sync/useSignOutFlow.ts` + `src/features/sync/SignOutDialogs.tsx` (Keep / Remove with the two unknown-count confirmations when the store is not readable), `src/features/sync/OtherAccountData.tsx` (unknown-count path via `inactiveStoreReadable`); add `sync` keys `updateRequired.*`, `unreadable.*` to `src/i18n/locales/{ar,en}/sync.json` verbatim (depends T014, T015)

**Checkpoint**: 004 removal and open paths now file-safe; newer / unreadable stores reach their
safe states online and offline and can never be rebuilt; `npm test` green incl. the adjusted 004
baseline.

**Phase 1–2 evidence (2026-12-03)**: every new test file ran red first (module missing / assertions
failing), then green. `npm run typecheck`: only the baseline `src/dev/DesignSystemPreview.tsx:139`;
`npm run lint`: clean; `npm test`: 91 suites passed, 4 skipped (live RLS, no env), **650 passed**,
49 skipped = 004 baseline 565 − 2 (`deleteDb.test.ts`) + 8 (`dbFiles.test.ts`) = 571, + 79 new
007 cases. Every W1–W10 version matched the real-SQLite oracle. Deviations: (1) `sign-out`,
`inactive-removal`, `auth-expiry` and `store-discovery` suites each got one
`jest.mock('expo-file-system', …)` line (node-fs helper over their temp dir), assertions unchanged —
they cannot stay byte-unchanged once removal/detection use expo-file-system; (2) `useAuth.ts`,
`routeGuard.ts`, `useDeleteAccount.ts` got type-level follow-ups of U3 (`accountOf`,
`withoutSession`); (3) new `src/features/sync/BlockedStoreView.tsx` holds the two guard screens
(`SessionCheckView`, auth feature, left unchanged). T063-007 (B007) not run — Phase 3.

---

## Phase 3: Polish, Gated Verification, Wrap-up

- [X] T062-007 Copy and design static review for the new `sync` keys and guard screens: [ui-screens](contracts/ui-screens.md) §Copy review checklist and zero hardcoded user-facing strings / semantic tokens only — **2026-12-03**: `updateRequired.*` / `unreadable.*` verbatim from spec §Copy in ar and en; `i18nParity` passes; new keys spell `نهائيًا` only; unsynced count stated as unknown, never estimated; `BlockedStoreView`, `SignOutDialogs`, `OtherAccountData`, `_layout` have no hardcoded strings, colors from `useColors()`, type from `typography` / `fontFamily` tokens. User decision 2026-12-03: blocked sign-out dialog keeps title + Keep/Remove with no body. Note (outside 007): existing 004 keys `signOut.confirmDelete` / `signOut.anywayHint` spell `نهائياً`, left unchanged. Rendered ar-RTL/en-LTR light/dark check = D6-007 (T077, [GATED]).
- [X] T063-007 Run `npm run typecheck` (baseline: only `src/dev/DesignSystemPreview.tsx:139`), `npm run lint`, `npm test` (all suites; 004 baseline 565, adjusted per §Gates still passing); record the new passed count as **B007** in this task and in `.wolf/STATUS.md` — it is the phase-gate baseline of the next feature — **2026-12-03**: typecheck only the baseline error; lint clean; `npm test` 91 suites passed, 4 skipped (live), **650 passed**, 49 skipped. **B007 = 650.**
- [X] T068-007 [GATED] Build the 007 dev and release APKs (no native change expected; revert any `package.json` script rewrite by prebuild — cerebrum) and obtain a **004 release** APK for D0 (sourced at device-check time; any checkout or worktree needs the user's explicit request — see Notes) (depends T063-007) — **2026-12-05**: 004 release APK pulled from the phone (`pm path com.nuqta.app` → `adb pull`) to `D:/Android/nuqta-004-release-apk/nuqta-004-release.apk` (SHA-256 `798a8d30…`): versionName 0.1.0 / versionCode 1 (same as every build, so not decisive), not debuggable, installed 2026-12-03 11:05; byte-identical to the 004 release build output of 2026-12-03 11:04:52; Hermes bundle has 004 markers (`otherData`, `nuqta.pendingStoreRemoval`, `lockedStores`, old `deleteDb` pragmas) and no 007 markers. 007 built with `android/gradlew assembleDebug assembleRelease` (no prebuild, no native change; `package.json`/`app.json` unchanged): release `c67b6cef…` (not debuggable), debug `3d18e0ba…` (debuggable dev client), both contain `updateRequired`/`newer_schema`, no `deleteDb` pragmas; copies in `D:/Android/nuqta-007-apks/`. All three APKs share signer `fac61745…`, so the 007 release installs over the 004 release (D0).
- [X] T077 [GATED] D0 (004 release → 007 build on a disposable account with queued changes: store opens at schema 1, data and queue intact, syncs as in 004) and D6-007 (update-required, unreadable recovery and removal confirmations in ar-RTL/en-LTR, light/dark) (depends T068-007)
  - **D0 — PASS (2026-12-06)**, OnePlus <serial>, brand-new disposable account (accounts A/B untouched). Installed 004 release verified by APK SHA-256 798a8d30…. (1) Online: person D0Online + occasion D0Event synced (no "لم تُزامن بعد"). (2) Offline (airplane on, Wi-Fi off, no default network). (3) Offline: new person D0Offline, D0Online phone → 01012345678, new occasion D0OffEvent; pending banner "تغييرات محفوظة على هذا الجهاز: 3…". (4) `adb install -r` 007 release (c67b6cef…) offline: Success; firstInstallTime unchanged (upgrade, data kept). (5) 007 launch offline: Home, banner 3, persons (2) + occasions (2) with the same markers and phone; no update-required / unreadable screen. (6) Force-stop + reopen offline: same. (7) Reconnect: banner gone, all markers cleared, D0Online phone kept. (8) Force-stop + reopen online: same data, no markers, no banner. No error text at any step. Screenshots s01–s07 in the session scratchpad (not durable).
  - **D6-007 — RUN 2026-12-06, FAIL on DESIGN.md §54 (4 visual defects; behavior all correct)**. 007 release uninstalled, 007 debug (`3d18e0ba…`, debuggable) installed + Metro; user signed in to the same disposable account (store `nuqta-<account-id>.db`, the only store). Backup of db/wal/shm pulled to the PC first (SHA-256 f5cefc6b… / 5be17a19… / 8c67e761…). Unreadable: 0-byte `-journal` placed via run-as → screen "تعذّر فتح بياناتك على هذا الجهاز. لم تتغير بياناتك." + Retry + Remove; Remove → confirmation 1 (Continue) → confirmation 2 ("احذف نهائيًا") → Cancel; Retry with journal still present → still unreadable; journal removed → Retry → Home. Update-required: a PC copy with `user_version = 3` (node:sqlite, single file, SHA-256 93fe689f…) replaced the store → screen "يلزم تحديث التطبيق" + Sign out; Sign out → Keep / Remove / Cancel dialog (Keep never tapped) → Remove → confirmations 1 and 2 → Cancel; file hash unchanged (93fe689f…) after every cancel. All of this in ar-RTL light + dark and en-LTR light + dark (en via temporary `appLanguage = 'en'`, Metro bundle, reverted; `git diff` of `src/i18n/index.ts` empty). The final Remove was never pressed (that is D7/T072). Originals restored (hashes match the backup), journal and `/data/local/tmp` copies removed, store opens normally.
    - Defect 1 (ar, light + dark): the unreadable screen's destructive button shows "احذف البيانات من هذا"; the word "الجهاز" is clipped (the accessibility text is complete). en "Remove from this device" fits, so it is the Tajawal bold width.
    - Defect 2 (light, ar + en): status-bar icons stay white on the light background (barely visible).
    - Defect 3 (en, light + dark): all text renders in a thin system weight; titles and buttons not bold (`fontFamily` undefined for en).
    - Defect 4 (en): "Remove for good" wraps to two lines in the second confirmation's button.
    - Screenshots `d6-*.png` in the session scratchpad (not durable). T077 stays open until the defects are fixed or accepted.
  - **D6-007 defect fixes — 2026-12-06** (no copy changed; checked on the phone with the 007 debug build + Metro, using the same journal / `user_version = 3` test files, all removed afterwards; store restored, hashes match its pre-test backup):
    - Defect 1 — FIXED, device PASS (ar light + dark): `src/design-system/Button.tsx:140` + `:175-180` — a full-width button's label stretches to the button width (`alignSelf: 'stretch'`) instead of its measured width (Android measured the Tajawal Bold line ~4 px narrower than it drew it, so "الجهاز" wrapped onto a hidden line). Tried and dropped: `textBreakStrategy="simple"` (made the wrap visible), weight 600→700 (no change).
    - Defect 2 — FIXED, device PASS (ar + en, light + dark): `src/app/_layout.tsx:3,24-25` — `<StatusBar style="auto" />` from expo-status-bar (was never mounted): dark icons on light, light on dark.
    - Defect 3 — ACCEPTED by the user as a device setting, no code change: the OnePlus font-weight setting (`font_variation_settings=4196`) gives the system font one weight whenever the app asks for system font + `fontWeight` (400/600/700 identical; named aliases such as `sans-serif-black` do change weight). The app follows DESIGN.md §8 (English keeps the platform system font).
    - Defect 4 — FIXED, device PASS (en + ar, dark): `src/features/sync/SignOutDialogs.tsx:33-55` — `ConfirmSequence` shows its confirm as a full-width stacked destructive-outline action above Cancel (the existing D2 sign-out dialog pattern) instead of a half-width slot; "Remove for good" is on one line.
    - Gates: typecheck only the baseline `src/dev/DesignSystemPreview.tsx:139`; lint clean; `npm test` 91 suites passed, 4 skipped, **650 passed**, 49 skipped (= B007). `src/i18n/index.ts` temporarily 'en' for the device check, reverted (no diff). Before/after screenshots in the session scratchpad (`d6-*.png` = before, `after-*.png` = after; not durable). **T077 signed off by the user 2026-12-06** (3 defects fixed, defect 3 accepted as the phone's font-weight setting).
- [X] T070 [GATED] D3 (sign-out remove + inactive remove; (a) debug build file listing + md5 of the other account's four files, (b) release build re-sign-in evidence) and D4 (kill during removal → completed at next start before any store opens) — repeats 004 T055 side-file check (FR-025l) (depends T068-007)
  - **2026-12-06, 007 debug build + Metro, OnePlus <serial>.** Account 1 = the disposable D0 account (`<account-id>`); account 2 = `<account-id>` (the phone's Google account, signed in by an agent mis-tap on "Continue with Google", then confirmed by the user as not A/B and approved as account 2). A/B untouched.
  - **D3 (a) — PASS.** Account 1: Sign out → "احتفظ وسجّل الخروج" → its store became one inactive main file, md5 `7a8e7c77…`. Account 2 signed in (own store: .db/-wal/-shm). Sign-out remove of account 2 ("كل شيء مُزامن بالفعل" → "أزل وسجّل الخروج", no confirmation at 0 unsynced): account 2's `.db`, `-wal`, `-shm` absent (no `-journal` existed), account 1's file md5-identical (`7a8e7c77…`); `-wal`/`-shm`/`-journal` of account 1 absent before and after. Inactive remove: account 2 signed in again (Google), offline; Account screen "بيانات محفوظة من حساب آخر — غير نشطة منذ ٦‏/١٢‏/٢٠٢٦" → "إزالة" → one confirmation "إزالة البيانات المحفوظة؟" → "إزالة": account 1's file absent; account 2's three files md5-identical before/after (`5128aaca…`, shm `094ae4d4…`, wal `88f05840…`); account 2 stayed signed in, section gone. Reconnected.
  - **D3 (b) — PASS 2026-12-07** (007 **release** build `D:/Android/nuqta-007-apks/nuqta-007-release-d3b.apk`, built 2026-12-06 15:37 after the D6-007 fixes, i.e. the code D3 (a) ran on; not rebuilt from 0c5f29c, since a checkout would be a Git operation. Signed with the Android Debug keystore, cert SHA-256 `fac61745…`, not debuggable. OnePlus <serial>; evidence `D:/Android/nuqta-007-d3b-evidence/`). App data cleared by uninstall + install (`pm clear` refused on OnePlus: SecurityException CLEAR_APP_USER_DATA), user-approved, phone data disposable. Account 1 = disposable `…nuqta-005` (`02d9cdad-…`, 436 persons on DEV); account 2 = `<account-id>` (the phone's Google account, approved as D3 account 2 on 2026-12-06). A/B untouched; no new user created; no Auth setting changed.
    - Fresh start: Welcome without saved-data note. Account 1 signed in → 436 persons (= DEV). Offline: added "D3b Keep" (banner 1). Sign out → "احتفظ وسجّل الخروج" → Welcome "توجد بيانات محفوظة على هذا الجهاز…" (no identity shown).
    - Online: account 2 (Google) signed in; added "D3b Synced" online (on DEV, v1). Offline: added "D3b Unsynced" (banner 1). Sign out → "أزل على أي حال" → confirm "إزالة التغييرات غير المُزامنة … عددها: 1" → "أزل على أي حال" → Welcome (saved-data note stays = account 1's kept store).
    - Online re-sign-in of account 2: setup spinner (first-time setup), then Home; **no unreadable screen**; persons = "D3b Synced" only (1); "D3b Unsynced" gone; no pending banner; DEV never received it. → the removed account's main file did not survive (it would bring the change back) and no orphaned `-wal`/`-shm`/`-journal` survived (it would classify `unreadable`, R1 C2).
    - Other account: account 2 signed out with "أزل وسجّل الخروج" (0 unsynced). Account 1 signed in → its kept store opened: 437 persons incl. "D3b Keep", which then synced (DEV 13:22 UTC, account 1 now 437 persons). The kept store was intact through the other account's removal.
    - Not possible on a release build: per-file md5. `run-as` is unavailable on release, which is why the spec defines (b) by indirect evidence; the direct md5 proof is D3 (a) on the debug build of the same code.
  - **D4 — PASS (simulated interruption, user-approved method)**: a real kill cannot be timed inside the millisecond removal, so the post-step-2 crash state was recreated: app force-stopped, `databases/RKStorage` backed up (md5 `1f0a07bb…`) with account 2's three store files, `nuqta.pendingStoreRemoval` set `[] → ["<account-id>"]` with the files present. Launch → sign-in screen; `files/SQLite` empty; marker `[]`, `nuqta.activeLocalAccount` and the session tokens gone (signed out locally); no store created. Completed at start before any store opened.
- [X] T072 [GATED: also needs U8 approval, else record "automated SC-011 evidence only"] D7 update-required screen on a dev build with a test-only `user_version = 3` store in a disposable account's sandbox: screen shown, files byte-identical, Keep keeps files, Remove after two confirmations deletes all four (depends T068-007)
  - **D7 — PASS 2026-12-06** (007 debug + Metro, account 1 = disposable D0 account, its data reloaded from the server after D3: D0Offline, D0Online). Backup of its .db/-wal/-shm to the PC (md5 `5128aaca…` / `7a54adef…` / `4a3bbd52…`); a PC copy with `user_version = 3` (node:sqlite, single file, md5 `891669e4…`) replaced them. Launch → "يلزم تحديث التطبيق" + Sign out; file md5 unchanged, no side files created. Sign out → "احتفظ وسجّل الخروج" → signed out ("توجد بيانات محفوظة على هذا الجهاز…"), file md5 unchanged (Keep keeps files). User signed in again → update-required again, md5 unchanged. Sign out → "أزل وسجّل الخروج" → "متابعة" → "احذف نهائيًا": `files/SQLite` empty (all four absent), signed out, marker `[]`, sign-in screen without the saved-data note. Approved wipe of the disposable account's local data; its server data untouched.
- [X] T074-007 Wrap-up: `.wolf/STATUS.md` (007 done section, baseline B007, next quest = 005, FR-025j release note / known limitation: builds released before 007 have no newer-schema guard, downgrade unsupported), `.wolf/cerebrum.md` learnings, `.wolf/buglog.json` for fixed bugs; tick tasks only with recorded evidence — **2026-12-06**: STATUS.md 007 section (state, B007 = 650, open item T070 D3 (b), next quest 005, FR-025j note), cerebrum learnings (device-test methods), buglog bug-007-d6-visual-defects already logged. Ticked only T072, T077, T074-007; T070 left open (D3 (b) needs the release build).

---

## Dependencies & Execution Order

- **Authorization gate**: explicit user authorization of implementation → everything. Branch
  creation is a separate explicit request.
- **Phase 1**: T001-007 [GATED] independent (docs only). T003 first.
- **Phase 2**: T007 ∥ T008 → T009 → T010 → T011 → T076 → T012 → T013 ∥ T014 → T015 → T016.
- **Phase 3**: T062-007, T063-007 after Phase 2; [GATED] T068-007 → T077, T070, T072; T074-007 last.
- **Downstream**: 005 starts only after 007's Phase 2 checkpoint (005 T019 needs T016 and T076).

## Implementation Strategy

1. Phases 1–2 = a shippable safety release (plan step 2–3).
2. Gated device checks, then release 007 on its own.

**Release rule**: all phases required for release, including T001-007 (ADR-027 recorded; status
`Accepted` if the user approved its text, otherwise `Proposed`), D0, D3, D4, D6-007 and D7 (D7 per
U8).

## Notes

- Never mark a task `[X]` without recorded evidence (cerebrum 2026-09-16).
- No Git add/commit/push/merge/branch without an explicit request for that exact operation
  (Constitution X).
- `ponytail:` comment required for the known ceiling: whole-WAL read (T009).
- `tests/unit/local/deleteDb.test.ts` is deleted by T010 (replaced by `dbFiles.test.ts`).
- **D0 source APK**: D0 needs a 004 release APK. Sourcing it is deferred to device-check time (user
  decision 2026-12-03). If none is stored then, building one from `master @ a5637c8` needs a checkout or
  worktree — a Git operation that requires the user's explicit request for that exact operation
  (Constitution X); none is done now.
