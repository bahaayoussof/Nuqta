---

description: "Task list for 012 Profile and Account Screen"
---

# Tasks: Profile and Account Screen

**Input**: Design documents from `specs/012-profile-screen/` — [plan.md](plan.md),
[spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/auth-repository.md](contracts/auth-repository.md),
[contracts/account-ui.md](contracts/account-ui.md), [quickstart.md](quickstart.md), and the design
files in `design/`.

**Tests**: Included. Constitution VII requires tests for validation and mutation flows, and the
owner asked for the pending-email unit test (R6).

**Rules for every task**:
- No Git write operations (Constitution X).
- The three DEV dashboard auth settings are the owner's; read and record them, never modify them.
- No hardcoded strings; styles through `createStyles` (011).
- RTL alignment uses `alignItems: 'flex-start'`, never `textAlign` (bug-035).
- No new dependency.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3, US4, US6 (US5 was removed by the owner)

---

## Phase 1: Setup (checks before any code)

- [ ] T001 Record the three DEV auth settings read-only in the Evidence section of `specs/012-profile-screen/tasks.md`: "Secure email change" (expected ON), "Require current password when updating" (expected ON), "Secure password change" (expected OFF). No agent tool exposes these settings, so the owner reads them in the dashboard (Authentication) and the agent records the values. The agent MUST NOT change them. If any value differs from what is expected, stop and report: R7/R8 and FR-015/FR-020 depend on them.
- [ ] T002 Capture the provider's actual error codes on DEV (owner-approved 2026-12-10). Use ONLY throwaway DEV accounts from the existing `zokavic1+nuqta-*` test accounts, never the owner's own account. If any step would touch the owner's real account (sign-in, email, password, deletion), stop and ask. Record the following in Evidence:
  - `updateUser({ password, current_password })` with a wrong current password, with the same password, and with a weak password
  - `updateUser({ email })` with an address already in use, an invalid address, and after hitting the rate limit
  - With one email-change link opened, `getUser()` shows `email` unchanged and `new_email` set
  - Opening a link while signed in on the phone lands on Home without an error screen

  Restore the test accounts' original passwords and emails afterwards.
- [X] T003 Baseline gates: run `npx tsc --noEmit`, `npx eslint .` and `npx jest`, and record the pass/skip/fail counts in Evidence.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: tokens, the shared visuals, the pure rules and the account-details read that every story uses.

- [X] T004 Add palette roles `heroStart`, `heroEnd` and `wordmark` to both schemes in `src/design-system/palette.ts`:
  - dark: `heroStart` #1C2634, `heroEnd` #0B0F17, `wordmark` #FFFFFF
  - light: `heroStart` #FFFFFF, `heroEnd` #F7F8FB, `wordmark` #0F172A

  In `src/design-system/tokens.ts`, add `componentSize.avatar = 80` and `heroWordmarkOpacity = { dark: 0.10, light: 0.07 }` (R2, R3, FR-002, FR-003a).
- [X] T005 [P] Create `src/design-system/Wordmark.tsx`, a `react-native-svg` `Svg` + `Path`:
  - Use the `d` from `specs/012-profile-screen/design/nuqta-wordmark.svg` verbatim.
  - Keep `viewBox="38 38 294.72 177.17"`, `fillRule="evenodd"`, `strokeWidth={0.7}`, `strokeLinejoin="round"`.
  - Fill and stroke are `currentColor` via the `color` prop. Props: `width`, `color`, `opacity`.
  - Set `accessible={false}` (R1).
- [X] T006 [P] Add the `destructive-text` variant to `src/design-system/Button.tsx`: no border, transparent background, `destructive` text colour, the same `componentSize.buttonHeight` and touch target as the other variants (R12). Test it in `tests/unit/design-system/Button.test.tsx`: renders the label, calls `onPress`, and is disabled when `disabled`.
- [X] T007 [P] Create `src/features/account/signInMethods.ts` with three pure functions:
  - `signInMethodsOf(user)`: from `user.identities[].provider`, falling back to `app_metadata.providers`. Returns a de-duplicated subset of `['google', 'email']` in that order, or `[]` with no user.
  - `editCapabilities(methods)`: the table in `data-model.md` §EditCapabilities, with one PR 1 difference: the email row is NEVER editable (no pencil for anyone), an email-only account's email row has no pencil and no lock reason, and Google accounts keep their locked reason. The email-only pencil is switched on in T040 (same PR since 2026-12-11).
  - `isolateLtr(text)`: wraps in U+2066 … U+2069.
- [X] T008 [P] Unit tests for T007 in `tests/unit/account/signInMethods.test.ts`: every row of the EditCapabilities table as it applies in PR 1 (`['email']` email has no pencil and no reason; `['google']`; `['google','email']`; `[]`); identities versus `app_metadata` fallback; duplicates; `isolateLtr` output.
- [X] T009 Extend `AuthRepositoryError`'s category union in `src/services/auth/authRepository.ts` with `email_in_use`, `email_invalid`, `rate_limited`, `wrong_current_password` and `same_password` (contracts/auth-repository.md). Leave `completePasswordReset`'s mapping unchanged.
- [X] T010 Add `getAccountDetails(profile: Profile)` to `src/services/auth/authRepository.ts` per contracts/auth-repository.md:
  - Online: `supabase.auth.getUser()`. Offline: the stored session's user. With no user: `{ email: profile.email, pendingEmail: null, signInMethods: [] }`.
  - Return `pendingEmail = user.new_email ?? null`.
  - When `user.email !== profile.email`, update `profiles` with `{ email: user.email, updated_at }` (the CONFIRMED address only; `new_email` is never written, R6 owner rule) and return the updated `profile`.
  - A failed sync is logged and ignored. It never throws for offline.
- [X] T011 Unit tests for T010 in `tests/unit/account/getAccountDetails.test.ts`, with mocked supabase:
  - **(a) pending change (owner-required)**: `user.email = old`, `new_email = new`, `profile.email = old` → no `profiles` update is issued, the returned profile email stays `old`, and `pendingEmail = new`.
  - **(b) pending change with a stale profile**: `user.email = confirmed`, `new_email = other`, `profile.email = stale` → the update payload's `email` is `confirmed`, never `other`.
  - **(c) change confirmed**: `user.email = new`, `profile.email = old` → updated to `new`.
  - **(d) offline**: falls back to the session user.
  - **(e) no user** → `[]` methods.
  - **(f) update fails** → details still returned.
- [X] T012 Create `src/features/account/useAccountDetails.ts`: a TanStack query `['auth', 'accountDetails', userId]` over `getAccountDetails`. When it returns an updated profile, write it into the session query cache (`authSessionQueryOptions.queryKey`) and the local store's `setProfile`, and nothing from `pendingEmail` (R6).
- [X] T013 Add every auth-namespace key from contracts/account-ui.md §Strings to `src/i18n/locales/ar/auth.json` and `src/i18n/locales/en/auth.json`.

  Value changes:
  - `account.title` → «الحساب والملف الشخصي» / "Account and profile"
  - `account.email` → «البريد الإلكتروني» / "Email"
  - `account.signOut` → «تسجيل الخروج» / "Sign out"
  - `account.delete.action` → «حذف الحساب نهائياً» / "Delete account permanently"

  New keys: `errors.signInRequired` (U2, see T024), `passwordLabel`, `change`, `signInMethod.*` (google «حساب Google», email «إيميل وكلمة سر», unknown "—"), `locked.*`, `edit.*`, `nameEdit.*` and `passwordEdit.*`. The `emailEdit.*` keys (caveat = the approved draft) and `edit.email` are added with US4 (T040), not here, so no unused strings land before it.

  Leave every `account.delete.*` dialog key and the sign-out dialog keys untouched. Confirm the 011 completeness test passes.

**Checkpoint**: tokens, Wordmark, Button variant, rules, account details and strings are ready.

---

## Phase 3: User Story 1 — See my account on a screen that looks right (P1) 🎯 MVP

**Goal**: the new layout with the four defects gone, in ar/en × dark/light, with the actions pinned.

**Independent Test**: open the screen with an email account and a Google account in all four combinations on a short and a tall screen; compare with `design/profile-*.jpg`, except for the camera badge (none) and the gap (none) (FR-008).

### Tests for User Story 1

- [X] T014 [P] [US1] Integration test `tests/integration/account/account-screen.test.tsx`, for each of `['email']`, `['google']`, `['google','email']` and `[]`:
  - Order: header title, hero (name, email), card rows الاسم / البريد الإلكتروني / كلمة السر / طريقة تسجيل الدخول, then «تسجيل الخروج» and «حذف الحساب نهائياً».
  - Pencil on the name always; no pencil on the email for any account (PR 1); Google accounts show the email lock reason.
  - The تغيير chip only when the account has email/password.
  - Locked rows show their reason and no pencil or chip.
  - The sign-in value strings are exact: «حساب Google», «إيميل وكلمة سر».
  - The email is rendered through `isolateLtr`.
  - The avatar has no badge and no press handler, and is not accessible.
  - Locked rows announce their reason (C1): the Google email row's and the Google-only password row's accessibility label contain the lock-reason text.
  - No pending line here (its strings ship with US4); T040 adds it and its test.
- [X] T015 [P] [US1] Update `tests/integration/auth/account-profile-view.test.tsx` to the new labels and structure. Keep its intent: identity shown, both actions present, no language/theme/currency controls.

### Implementation for User Story 1

- [X] T016 [P] [US1] Create `src/features/account/ProfileHero.tsx`:
  - Background: an absolutely-filled `Svg` gradient. Dark: `RadialGradient` `heroStart`→`heroEnd`. Light: vertical `LinearGradient` `heroStart`→`heroEnd`.
  - `Wordmark` at 60% of the hero width, colour `wordmark`, opacity `heroWordmarkOpacity[scheme]`.
  - Placeholder avatar: a solid circle `componentSize.avatar` in `surfaceSubtle` with the `account` icon, overlapping the wordmark bottom with its centre at about 87% of the wordmark height (R3). No badge, no `onPress`, `accessible={false}`.
  - Name (`title`) and `isolateLtr(email)` (`secondary`), centred with `alignItems: 'center'`.
  - Root `flexGrow: 1`, with a min height equal to its content (R4, FR-002, FR-003, FR-005).
- [X] T017 [P] [US1] Create `src/features/account/ProfileCard.tsx` with an internal `ProfileField`:
  - Each field: label (`secondary`, `textSecondary`) above value (`bodyStrong`, `textPrimary`), the column aligned with `alignItems: 'flex-start'` (bug-035). At the end edge: the `pen` icon (18 dp, `textMuted`, `hitSlop` to 44 dp), or a `Badge tone="info"` «تغيير», or nothing.
  - A lock reason line in `textMuted` when locked.
  - `hairlineWidth` dividers in `divider` between rows and none after the last. The card is `surface`, `radius.lg`, with `spacing.margin` horizontal margin.
  - Rows and capabilities come from `editCapabilities`, the pending line from `pendingEmail`, the email value from `isolateLtr`.
  - Accessibility labels per contracts/account-ui.md §Accessibility (FR-004 to FR-006, FR-014, FR-021, FR-030).
- [X] T018 [US1] Rewrite `src/app/(app)/account/index.tsx` per contracts/account-ui.md §Account screen tree:
  - `AppHeader` (title `account.title`).
  - `ScrollView` with `contentContainerStyle={{ flexGrow: 1 }}`, containing `ProfileHero` and `ProfileCard`.
  - Pinned footer OUTSIDE the scroll: the existing delete-failure `Toast`, `Button variant="secondary"` (`account.signOut`) and `Button variant="destructive-text"` (`account.delete.action`), with `paddingBottom: insets.bottom + spacing.space6`.
  - Keep `useSignOutFlow`, `useDeleteAccount`, `Dialog` and `SignOutDialogs` exactly as today.
  - Remove `OtherAccountData` and the `sync:help.singleDevice` text (FR-010).
  - The name pencil and the تغيير chip `router.push` to `/(app)/account/name` and `/(app)/account/password`. No email route exists in PR 1.
  - Uses `useAccountDetails`.
- [X] T019 [US1] Move the "saved data from another account" entry into Settings in `src/app/(app)/(tabs)/settings.tsx`: render `<OtherAccountData />` directly after `<SyncStatusIndicator />` (the sync section), before the account row. Its behaviour is unchanged: it renders nothing without inactive stores, with the same confirmations (004 FR-017e, spec FR-010).
  - MUST land in the same PR as T018, which removes the entry from the Account screen.
  - Move the tests that reach the entry through the Account screen to render Settings instead: `tests/integration/auth/sign-out.test.tsx`, `tests/integration/sync/unreadable-store.test.ts`, `tests/integration/sync/newer-schema.test.ts` (only the screen they render changes; their assertions stay).
  - Add one case to `tests/integration/settings/settings-screen.test.tsx`: with an inactive store the entry shows below the sync status, and without one it is absent.
- [X] T020 [US1] Phone check on the DEBUG build: quickstart P1 to P4 in ar-dark, ar-light, en-dark and en-light, plus the four defects (SC-002), against `design/profile-dark.jpg` and `design/profile-light.jpg`. Save screenshots under `specs/012-profile-screen/evidence/us1/` and record the result in Evidence.

**Checkpoint**: the new screen works with the Settings move. The name pencil and the تغيير chip lead to routes created in US2 and US3, which ship in the same PR 1.

---

## Phase 4: User Story 2 — Change my name (P1)

**Goal**: any account edits its display name; it shows everywhere at once and survives a restart.

**Independent Test**: edit the name on a Google and an email account; Home and Account update; the name is kept after a restart and offline.

- [X] T021 [P] [US2] In `src/features/auth/schemas.ts`, extract `displayNameField`:

  ```ts
  z.string().trim().min(1, 'signUp.errors.displayNameRequired').max(DISPLAY_NAME_MAX_LENGTH, 'signUp.errors.displayNameTooLong')
  ```

  Use it in `signUpSchema` (unchanged behaviour) and in a new `nameChangeSchema` plus `nameChangeFormOptions`. Data-model rules: "trim, ≥ 1" and "≤ 100".
- [X] T022 [P] [US2] Unit tests in `tests/unit/account/schemas.test.ts` (name part): empty, spaces only, 100 characters accepted, 101 refused, trimmed value. The sign-up schema tests still pass.
- [X] T023 [US2] Add `updateDisplayName(name)` to `src/services/auth/authRepository.ts`: `profiles.update({ display_name: name.trim(), updated_at }).eq('id', uid).select(...).single()` returning the mapped `Profile`. Errors are `network`, `server_error` and `invalid_session` (contracts/auth-repository.md).
- [X] T024 [US2] Create `src/features/account/useProfileEdits.ts` with the name mutation. On success, write the profile into the session query cache and `store.setProfile`.

  Map errors:

  | Error | Handling |
  |---|---|
  | `network` | `sync:errors.needsConnection` |
  | `invalid_session` | Handled exactly like sign-out and delete (analysis U2). The mutation MUST run through TanStack `useMutation`, so the global `handleBackendError` (`src/features/auth/routeGuard.ts`, installed in `src/app/_layout.tsx`) pauses sync with `auth_required`, stops the engine and makes the session entry session-less, exactly as for every other backend call. The form also shows a new inline copy `account.errors.signInRequired` («ادخل بحسابك تاني عشان التعديل ده يتحفظ.» / "Sign in again to save this change."), and the change is NOT saved. `sync:status.signInRequired` is not reused, because it says edits are kept on the device, which is false for online-only profile edits. Never fail silently and never add a second handler. |
  | anything else | a "not saved, try again" key (R9, R10) |

  `updateDisplayName` (T023) MUST classify an auth rejection (HTTP 401 / JWT expired, after supabase-js has already tried its own refresh) as `invalid_session`.
- [X] T025 [US2] Create `src/app/(app)/account/name.tsx`: `FormScreen` without an identity header, one `TextInput` prefilled with the current name, `nameChangeFormOptions`, save → mutation → `router.back()` (FR-011 to FR-013).
- [X] T026 [US2] Integration test `tests/integration/account/name-edit.test.tsx`:
  - Success updates the Account screen and the Home greeting.
  - Empty and 101 characters are blocked with the sign-up messages.
  - Offline shows needs-connection and the old name stays.
  - A server error keeps the old name and allows a retry.
  - Session expired mid-edit (U2): the repository throws `invalid_session`. The old name stays, the form shows the sign-in-required copy, and `handleBackendError` ran: the sync pause was written as `auth_required` and the session cache is session-less. Use the same assertions as the existing invalid-session tests.
  - Language switch mid-edit (U1): with text typed in the field, switch `i18n` to the other language; the typed text is still in the field and the labels change.

---

## Phase 5: User Story 3 — Change my password (P2)

**Goal**: email/password accounts change their password with the current one; Google-only accounts see a locked row.

**Independent Test**: change the password; sign in with the new one (works) and the old one (refused).

- [X] T027 [P] [US3] Add `passwordChangeSchema` + `passwordChangeFormOptions` to `src/features/auth/schemas.ts`:
  - `currentPassword` min 1 → `account.passwordEdit.errors.currentRequired`
  - `newPassword` min `PASSWORD_MIN_LENGTH` → the sign-up too-short key
  - `passwordConfirmation` must equal `newPassword` → the sign-up mismatch key
- [X] T028 [P] [US3] Unit tests in `tests/unit/account/schemas.test.ts` (password part): each rule above.
- [X] T029 [US3] Add `changePassword({ currentPassword, newPassword })` to `src/services/auth/authRepository.ts`: `supabase.auth.updateUser({ password: newPassword, current_password: currentPassword })`, no sign-out.

  Map errors using the codes recorded in T002:

  | Provider error | Category |
  |---|---|
  | wrong current | `wrong_current_password` |
  | `same_password` | `same_password` |
  | `weak_password` | `weak_password` |
  | other | `network` / `server_error` / `invalid_session` |

- [X] T030 [US3] Unit tests `tests/unit/account/changePassword.test.ts`: each error mapping; success keeps the session (`signOut` is not called).
- [X] T031 [US3] Add the password mutation to `src/features/account/useProfileEdits.ts`, with error keys `passwordEdit.errors.wrongCurrent`, `passwordEdit.errors.same`, the provider weak-password key, and needs-connection. `invalid_session` is handled exactly as in T024 (global `handleBackendError` plus the inline sign-in-required copy, U2).
- [X] T032 [US3] Create `src/app/(app)/account/password.tsx`: `FormScreen` with three secure `TextInput`s (current, new, again). On success, `router.back()` and a success `Toast` (`passwordEdit.changed`) on the Account screen (FR-019, FR-020).
- [X] T033 [US3] Integration test `tests/integration/account/password-change.test.tsx`:
  - Validation messages.
  - Wrong current, same and weak errors shown inline.
  - Success returns with the toast and the session kept.
  - Offline shows needs-connection.
  - Session expired mid-edit (U2): `invalid_session` leaves the password unchanged, shows the sign-in-required copy, and `handleBackendError` ran (`auth_required` pause, session-less cache).
  - A Google-only account has no chip and shows the lock reason (FR-021).
- [ ] T034 [US3] Phone/DEV check, quickstart P6: wrong current refused; success; then sign out and confirm the new password works and the old one fails (SC-004). Record the time from opening the screen to success (A1). Record in Evidence and restore the test account password.

---

## Phase 6: User Story 4 — Change my email (P2) — same PR (owner, 2026-12-11: the PR 2 split is dropped)

**Goal**: email-only accounts request a change; the caveat is shown before submitting; the pending address is shown; the confirmed address is the only one ever stored.

**Independent Test**: request a change, open one link (nothing changes), open the second (new email on the next load, old one refused); a Google account is locked.

- [X] T035 [P] [US4] Add `emailChangeSchema(currentEmail)` + form options to `src/features/auth/schemas.ts`:
  - Trimmed, well-formed (sign-up email keys).
  - Not equal to the current email case-insensitively → `account.emailEdit.errors.same`.
- [X] T036 [P] [US4] Unit tests in `tests/unit/account/schemas.test.ts` (email part): invalid, same (with different case), valid.
- [X] T037 [US4] Add `requestEmailChange(newEmail)` to `src/services/auth/authRepository.ts`: `supabase.auth.updateUser({ email }, { emailRedirectTo: OAUTH_REDIRECT_URL })` returning `{ pendingEmail }`.

  Map errors using the codes recorded in T002:

  | Provider error | Category |
  |---|---|
  | `email_exists` | `email_in_use` |
  | `email_address_invalid` | `email_invalid` |
  | `over_email_send_rate_limit` | `rate_limited` |
  | other | `network` / `server_error` / `invalid_session` |

  It writes nothing to `profiles` (R6).
- [X] T038 [US4] Unit tests `tests/unit/account/requestEmailChange.test.ts`: each mapping; success issues no `profiles` write.
- [X] T039 [US4] Add the email mutation to `src/features/account/useProfileEdits.ts`. On success, invalidate `['auth', 'accountDetails', userId]` (so `pendingEmail` shows) and write nothing to the session profile. Error keys: `emailEdit.errors.inUse`, `emailEdit.errors.rateLimited`, the sign-up invalid key, and needs-connection.
- [X] T040 [US4] Create `src/app/(app)/account/email.tsx`:
  - `FormScreen` whose `note` is `account.emailEdit.caveat`, visible before submit (FR-016).
  - One email `TextInput`.
  - On success, show `emailEdit.sent`, then `router.back()`.
  - Reachable only when `editCapabilities` allows it; a direct visit by a Google account goes back (FR-014).
  - Switch on the email-only pencil: change `editCapabilities` in `src/features/account/signInMethods.ts` to the full `data-model.md` table, wire the email pencil in `src/app/(app)/account/index.tsx` to `/(app)/account/email`, and update `tests/unit/account/signInMethods.test.ts` and `tests/integration/account/account-screen.test.tsx` to expect the pencil for email-only accounts.
- [X] T041 [US4] Integration test `tests/integration/account/email-change.test.tsx`:
  - The caveat is visible before typing.
  - Success shows sent, and the Account row then shows the current email plus the pending line.
  - In-use, invalid, same and rate-limited errors.
  - A second request replaces the pending address (C2): after two successful requests the row shows only the latest pending address.
  - Offline.
  - A Google account has no pencil and a direct route visit returns.
- [ ] T042 [US4] Phone/DEV check, quickstart P7 (SC-005):
  - The caveat is shown.
  - With one link opened, the old email still signs in and the screen is unchanged plus the pending line.
  - With both links opened, the new email shows on the next load and `profiles.email` = new (read via the Supabase MCP `execute_sql` SELECT on DEV, read-only); the old email is refused.

  - Expired link (C2): open an expired or already-used link; the old email still signs in (phone observation).

  Restore the test account email and record the result in Evidence.

  **PARTIAL, not verified (owner, 2026-12-11)**: the caveat, the request, one link and the pending line ran; the two-link confirmation, the second request replacing the pending address and the old-address-refused check are NOT RUN because of DEV's mail rate limit. See Evidence §US4 checkpoint. Stays unchecked.

---

## Phase 7: User Story 6 — Sign out and delete account, unchanged (P1)

**Goal**: the existing flows behave exactly as before from the new footer.

**Independent Test**: sign out with and without pending changes; delete with cancel, confirm and failure.

- [X] T043 [US6] Run and, where needed, update only the action labels in `tests/integration/auth/delete-account.test.tsx`, `delete-account-confirm.test.tsx`, `delete-account-failure.test.tsx`, `delete-account-offline.test.tsx` and the sign-out tests that render the Account screen. Dialog copy assertions MUST stay unchanged. Add one assertion that the delete action uses the `destructive-text` variant and the sign-out button keeps `secondary` (FR-029, FR-029a).
- [X] T044 [US6] Phone check, quickstart P9: sign out (keep and remove paths), delete cancel, and one confirmed deletion. The confirmed deletion uses ONLY a throwaway DEV account from the `zokavic1+nuqta-*` test accounts, never a real one; if the phone is signed in to the owner's account, stop and ask before switching. Record in Evidence.

---

## Phase 8: Polish & Cross-Cutting

- [ ] T045 [P] Documentation:
  - `files/design/DESIGN.md` §36: one note that identity is editable per 012 (name always, email for email-only accounts, password via تغيير) and that actions stay pinned at the bottom.
  - `specs/001-authentication/spec.md` FR-023: append "name/email editing superseded by 012-profile-screen".
- [ ] T046 [P] Grep `src/` and `tests/` for leftovers: `OtherAccountData` is imported only by Settings (`src/app/(app)/(tabs)/settings.tsx`) and the sync feature, and nothing imports it from the account screen; no `camera` / `avatar_path` / `storage` references added by 012; no hardcoded Arabic or English strings in the new files.
- [ ] T047 Gates: `npx tsc --noEmit`, `npx eslint .`, `npx jest` (count ≥ the T003 baseline plus the new tests, 0 failures), plus a scratch tsconfig typecheck of the new tests (cerebrum). Record in Evidence.
- [ ] T048 Full phone pass, quickstart P1 to P10 (both languages, both themes, largest font, offline, language/appearance switch with the screen open), plus the Settings entry from T019 shown under the sync status when another account's data exists. P7 (email) is covered by T042. Fill Evidence and leave the phone on Appearance System and Language as found.

---

## Dependencies & Execution Order

### Phase dependencies

- Setup (T001 to T003) comes first. T001 blocks US3 and US4; T002 blocks T029 and T037 (error codes).
- Foundational (T004 to T013) blocks every story.
- **One PR** (owner, 2026-12-11: the PR 2 split is dropped): Setup, Foundational, US1 (including the Settings move, which lands with the screen rewrite), US2, US3, US4, US6, then Polish.
- US1 comes before US2 and US3, which are reached from its pencil and chip.
- US2, US3 and US4 share `useProfileEdits.ts` and `schemas.ts`, so they run one after another (US2 → US3 → US4).
- US6 runs after the screen rewrite.

### Parallel opportunities

- Foundational: T005, T006 and T007/T008 together; T009 → T010 → T011/T012; T013 alongside them.
- US1: T014, T015, T016 and T017 in parallel, then T018.
- In each of US2 to US4, the schema and its test (T021/T022, T027/T028, T035/T036) run in parallel with the repository task.

## Parallel Example: User Story 1

```text
T014 account-screen integration test
T015 account-profile-view test update
T016 ProfileHero.tsx
T017 ProfileCard.tsx
→ then T018 screen rewrite + T019 Settings move (same PR) → T020 phone check
```

## Implementation Strategy

### MVP first

1. Setup and Foundational.
2. US1 plus US6 regression (T043): the new screen, defects gone, flows intact.
3. Stop and validate (T020, T044).

### Incremental delivery

One PR: US2 (name) → US3 (password) → US4 (email, the riskiest: two-link flow and provider
settings) → US6 → Polish. Each story ends with its own tests and its phone/DEV check.

## Notes

- US5 (photo upload) and FR-010 are removed; there are no tasks for them.
- The "saved data from another account" entry moves to Settings inside 012 (T019), in
  the same PR as the screen rewrite that removes it from the Account screen.
- DEV account rule: T002 and T044 use only throwaway `zokavic1+nuqta-*` test accounts; stop and ask
  before anything would touch the owner's own account.

## Evidence

### MVP checkpoint (2026-12-10): Setup, Foundational, US1 (no T019), US6 regression

- **T001**: OPEN. The owner reports the three DEV dashboard values; the agent does not read or change them. It blocks US3 and US4 only.
- **T002**: OPEN. It needs a throwaway `zokavic1+nuqta-*` password from the owner, and blocks T029/T037 only.
- **T003 baseline** (before 012 code): jest 1038 passed / 59 skipped / 0 failed; tsc clean; eslint clean.
- **After the MVP**:
  - jest: 1084 passed / 59 skipped / 0 failed (133 suites, 5 skipped). The "worker failed to exit gracefully" warning is the known leak noted in the buglog, not new.
  - tsc and eslint are clean.
  - A scratch tsconfig typecheck of the new and changed tests is clean.
- **T013**: the i18n completeness suite passes inside the full run.
- **T014/T043**: `tests/integration/account/account-screen.test.tsx` has 29 cases (4 method sets × 7, plus the actions variant check). No pending line in PR 1.
- **T015**: the source test was rewritten to the hero and card structure.
- **`delete-account-confirm.test.tsx`**: the "no credential" check now greps `useDeleteAccount.ts`, not the screen, because the screen now links to the password route. Dialog copy assertions are unchanged.
- **T020** (phone NE2215, debug build, test account `nuqta-005`, email/password):
  - Screenshots: `evidence/us1/{ar-dark,ar-light,en-dark,en-light}.png`.
  - The four defects are gone:
    1. No dotted circle.
    2. The email sits at the start edge in both languages.
    3. The sign-in strings are whole («إيميل وكلمة سر» / "Email and password").
    4. The card sits directly above the pinned actions.
  - Not checked on the phone: Google, both-methods and locked rows. Unit and integration tests cover them, but no Google test account was signed in.
  - Layout fixes found on the phone:
    - Hero `paddingVertical` 32→16 and footer bottom 24→16 dp, so the card fits above the actions on 360×804 dp.
    - Card text is stretched with `textAlign: 'left'`, which acts as start under the root RTL direction, because Android under-measured shrink-to-fit Tajawal text (bug-007): «كلمة السر» wrapped and «سر» was dropped.
- **T044**: PARTIAL. Delete → Dialog (unchanged copy) → إلغاء keeps the account. Sign-out (keep/remove) and the confirmed deletion are open: they need a throwaway account and its password from the owner (signing out of 005 needs a re-sign-in).
- **Known in PR 1**: the name pencil and the تغيير chip lead to Unmatched Route until US2/US3 add `/account/name` and `/account/password`. Resolved 2026-12-11: both routes exist.

### PR 1 checkpoint (2026-12-11): T019, US2, US3, T044

Throwaway account: `nuqta-012`, created from the app's own sign-up screen with an agent-chosen password, then deleted (below). The owner's account was never used.

- **T001**: still OPEN. The owner reads the dashboard; the agent changed nothing. Behavioural observation from T002 (not a dashboard read): "Require current password when updating" behaves as **OFF** on DEV.
- **T002** (password part only; the email part is in §US4 checkpoint), on `nuqta-012` via REST:
  - Same password → 422 `same_password`.
  - Too short → 422 `weak_password`. Password rules are checked before the current password.
  - Wrong `current_password`, and no `current_password` at all → **200, password changed**. So DEV does not enforce the current password today, and the `wrong_current_password` mapping (`current_password_mismatch` / `current_password_required` / `invalid_credentials`) is unverified against DEV.
  - A password change revokes the account's **other** sessions: the REST change signed the phone out (`invalid_session` → `auth_required` pause). The app's own change keeps its current session.
  - The test password was restored after each probe.
- **T019**: `<OtherAccountData />` renders right after `<SyncStatusIndicator />` in Settings. Test (a2) in `settings-screen.test.tsx`. Phone: the entry shows under the sync row with 005's kept store (`evidence/us1/t019-settings-other-data.png`).
- **US2, phone**:
  - The name screen matches the app's forms (`name-edit-ar-dark.png`, `name-edit-en-dark.png`).
  - An empty name shows «اكتب اسمك.».
  - Saving updates the hero, the card, the Home greeting and the DEV `profiles` row, and survives an app restart.
- **US3, phone**:
  - The three secure fields render in both languages (`password-ar-dark.png`, `password-en-dark.png`), with inline validation (`password-validation-en-dark.png`).
  - The same password shows its error inline (`password-same-error-ar-dark.png`).
  - On success the screen goes back, the toast «كلمة السر اتغيّرت.» shows above the footer (`password-changed-toast-ar-dark.png`), and the session stays.
  - **T034 / SC-004**: after a change, signing out and back in refuses the old password («الإيميل أو كلمة السر غلط.») and accepts the new one; the name persists.
  - Not done in T034:
    - **Wrong current password is NOT refused on DEV**, because of the setting above. FR-019 is enforced only once the owner turns that setting ON. The R8 fallback (re-authenticate before `updateUser`) needs owner approval.
    - A1 timing was not measured with a stopwatch; adb-driven changes took well under a minute.
  - The account was deleted afterwards, so its password needs no restore.
- **Fixes found on the phone**:
  - `Button`'s icon label «غيّر كلمة السر» dropped «السر» (Tajawal under-measure). Fixed with `numberOfLines={1}` and `adjustsFontSizeToFit`, with a unit test in `tests/unit/design-system/Button.test.tsx`.
  - The Account toast overlay sat under the sign-out button. Two causes: it was drawn first, and its `bottom: '100%'` resolved against the padded footer's content box. Fixed by moving it after the buttons and giving it an unpadded parent.
- **T044**:
  - The keep path signs out to Welcome with the "saved data" note, and the same account signs back in.
  - The remove path was checked earlier on `nuqta-012`.
  - **Confirmed deletion of `nuqta-012`**:
    1. Account → «حذف الحساب نهائياً» → «احذف نهائيًا».
    2. The local-data prompt appears; «احذفها», confirmed.
    3. Welcome shows «تم حذف حسابك.» (`t044-deleted-ar-dark.png`).
  - DEV read-only check: 0 `auth.users` rows for `nuqta-012`, 0 orphan `profiles`, and `nuqta-005` intact. Signing in as 012 is refused.
  - The phone was restored to `nuqta-005`, with its data intact, language Arabic, Appearance unchanged.
- **Gates**:
  - jest: 1130 passed / 59 skipped / 0 failed (133 suites, 5 skipped). The Button icon-label test was added after that run and passes on its own (3/3), making 1131.
  - The "worker failed to exit gracefully" warning does not come from the 13 changed suites (122 tests, clean on their own).
  - tsc is clean. The scratch tsconfig typecheck of the new and changed tests is clean. eslint on the changed files is clean.

### US4 checkpoint (2026-12-11): email change, same PR (owner dropped the PR 2 split)

Throwaway account: `nuqta-013`, created from the app's own sign-up screen with an agent-chosen password and confirmed via its Gmail link on the phone. Target addresses `nuqta-014` / `nuqta-015` (aliases, no accounts). The owner's account was never used. `nuqta-013` is still on DEV and signed in on the phone, with a pending change to `nuqta-014`, so the parked checks can resume on it.

- **Code and tests (T035–T041)**: done. Account suites 10/10, 120 tests.
- **T001 (behavioural, not a dashboard read)**: "Require current password when updating" still behaves **OFF**. On `nuqta-013`, the app's password screen with a wrong current password succeeded (`auth.users.updated_at` 08:37:05 UTC). T034 stays blocked; nothing was worked around. The password-reset retest "with it ON" was therefore not possible and was not run.
- **T042, phone (NE2215, debug build), PARTIAL**:
  - RAN: the caveat shows before typing, ar and en (`evidence/us4/email-caveat-ar-dark.png`, `email-caveat-en-dark.png`). The email pencil shows for email-only accounts.
  - RAN: request to `nuqta-014` → DEV mailed "Confirm your new email address" to BOTH `nuqta-013` and `nuqta-014` (auth_logs `mail.send` ×2, type `email_change`).
  - RAN: the Account row shows the current email plus «مستني التأكيد: …014…» / "Waiting for confirmation: …" (`pending-line-ar-dark.png`, `pending-line-en-dark.png`).
  - RAN: the `nuqta-014` link opened on the phone → `auth.users.email` and `profiles.email` stay `nuqta-013`, `email_change = nuqta-014`, `email_change_confirm_status = 1` (one of two links).
  - RAN (unplanned): the second request → 429 `over_email_send_rate_limit`; the screen shows «استنى شوية قبل ما تطلب تغيير تاني.» (`rate-limited-ar-dark.png`). T002 email code captured: `over_email_send_rate_limit`.
  - **NOT RUN, reason: DEV's mail rate limit** (built-in mailer, 2 sending requests per hour; the sign-up and the first change used both):
    1. Two-link confirmation: both links opened → new email on the next load, `profiles.email` = new.
    2. A second request replacing the pending address (C2), including opening the superseded link.
    3. The old address refused at sign-in after the change.
- **Fix found on the phone**: after saving, the keyboard stayed up for ~1.5 s over the toast. `email.tsx` and `password.tsx` now call `Keyboard.dismiss()` before `router.back()` (bug-257).
- **Gates (final, before commit)**: jest 1162 passed / 59 skipped / 0 failed (135 suites, 5 skipped); `npx tsc --noEmit` clean; scratch tsconfig typecheck of the tests clean; `npx eslint .` clean. An earlier run had one 5 s timeout in the untouched `language-switch.test.tsx` under load; it passed alone (5/5) and in this run.

### Password visibility toggle (owner request, 2026-12-11, before merge)

Every `secureTextEntry` field gets an eye button, from the shared `src/design-system/TextInput.tsx`: sign-in, sign-up, reset-password, and the three change-password fields. Each field holds its own state. The accessible label says what the next press does («اظهر كلمة السر» / «اخفي كلمة السر», "Show password" / "Hide password"). Icons: Solar broken `eye` / `eye-closed`, added to `Icon.tsx`. No "last character" behaviour.

**Layout (owner correction, same day)**: the first build put the eye at the trailing edge (the left in Arabic), where it met the Latin password text. Final: the password row is LTR in both languages. The text is left-aligned with `writingDirection: 'ltr'` (overriding the grouped presentation's RTL right-pin), the eye sits at the right, and the field has right padding (`spacing.space2`) so the text never reaches the eye.

- **Tests**: `tests/unit/design-system/TextInput.test.tsx` (5: the secure state and the label flip in default and grouped presentations; the English labels; in ar and en and in both presentations, an LTR row with the eye last, right padding on the field, and an input with `textAlign: 'left'` and `writingDirection: 'ltr'`; two fields independent; a plain field without a toggle). `password-change.test.tsx` adds "each field has its own eye toggle" (toggling the new field reveals only that field; labels `[show, hide, show]`). `icon.test.tsx`: approved names 53→55.
- **Phone (NE2215, debug build, dark), final build**:
  - Change password, ar: the revealed `abc12345` sits at the left and the masked "again" field also starts at the left. Eyes at the right ([921–981] vs input [99–897]). The current field stays masked (uiautomator `password` true/false/true). Screenshot: `evidence/us1/password-toggle-ar-dark.png`, dummy text only.
  - Sign-in, ar: field [123–873], eye [897–957]; masked text at the left. 013 was signed in through it. No screenshot is committed, because it shows the test address.
  - Sign-up, ar: eye at the right, text at the left, only the password field revealed (`password-toggle-signup-ar-dark.png`). Captured on the intermediate build: LTR row, before the explicit `textAlign`. The default presentation already rendered Latin text at the left, so it looks the same.
  - Change password, en: `password-toggle-en-dark.png` is from the first build. English was already text-left, eye-right, and is unchanged.
  - Reset-password: same component, not opened on the phone (it needs a recovery link, and mail is rate-limited).
  - The first build's sign-in check (eye at the left, label flip) is superseded.
