# STATUS — nuqta

> Single source of truth for resuming work. Read this FIRST when starting a session.
> Update this file at the end of every work phase so the next `/clear` resumes in 1 read.
> Last updated: 2026-10-25 (003 Occasions COMPLETE — committed `ca50043` on `feature/003-occasions`, merged locally into `master`, not pushed)

---

## 🚀 Next phase — next feature (Transactions, roadmap #4) — NOT started; begins only when the user starts `/speckit-specify`

- Push of `master` / `feature/003-occasions` to GitHub: only on explicit user request. Feature branch kept.
- Open follow-up carried forward (NOT implemented): **lost response** — server saves, app shows network error (a retry may duplicate). Recorded under ADR-004 in `specs/decisions.md` + `specs/003-occasions/checklists/design-review.md` §Follow-up; input for a future Offline-First / synchronization spec (idempotent writes, client-generated id / request key, reconciliation on retry).

## ✅ 003 Occasions — DONE 2026-10-25

- **Committed `ca50043`** "feat(occasions): implement occasions management" on `feature/003-occasions` (56 files, local); merged into local `master` with a normal merge after this status commit (user-approved). Not pushed.
- **All 51 tasks (T001a–T050) `[X]`**, each with recorded evidence in `specs/003-occasions/checklists/design-review.md`.
- **DEV migrations applied:** 0006 → `20261022104835`, 0007 → `20261022104852` (T043); advisors 0 occasions findings (T045); live RLS suite passed (T044, `npm run test:integration` 26 passed).
- **Acceptance passed:** emulator T046–T049 (Arabic RTL quickstart §5, Stitch comparison + §54, dark, English, user B isolation, Persons regression) + FormSelector export-variant check (ar light/dark, en). Final checks before commit: tsc 0, eslint 0, jest 46 passed / 3 skipped suites, 310 passed / 26 skipped, prettier clean on changed code.

### (history) 003 Occasions wrap-up entry

- **FormSelector decision DONE 2026-10-25 (user-approved):** shared `src/design-system/FormSelector.tsx` now = Stitch export variant — 36 dp `surfaceSubtle` icon well (radius `md`, icon `textSecondary`) at start, caption label stacked over value/placeholder + error, chevron at end; props unchanged, `OccasionForm` untouched. RTL fix during check: text column `alignItems: 'flex-start'`, no `textAlign` (bug-035). Docs: DESIGN.md §10, `contracts/ui-screens.md` (Selector rows), research R6, `checklists/design-review.md` §FormSelector export variant (T047 row → decided). Device: Add Occasion Arabic light (empty/errors/values) + dark, English LTR (temporary `appLanguage='en'` reverted, git diff checked). Checks: tsc 0, eslint 0, jest 46 passed / 3 skipped suites, 310 passed / 26 skipped, prettier clean on FormSelector.
- **T050 DONE**: anatomy rescanned (current), STATUS/memory/cerebrum/buglog updated, tasks.md 0 open boxes.
- **Future concern recorded (NOT implemented):** lost response — server saves, app shows network error (retry may duplicate). Logged under ADR-004 in `specs/decisions.md` + design-review §Follow-up, for a future Offline-First / sync spec (idempotent writes, client id / request key).
- Commit scope when asked: 003 code/specs/migrations/tests + modified Persons swap files + DESIGN.md + `specs/decisions.md`; `.wolf/*` / `CLAUDE.md` were excluded in past commits — ask.
- Device left: Arabic, light, signed in as T015 A, on app home (relaunched). Metro background on 8081.

### (done) 003 Occasions T050 entry

- **T046–T049 DONE 2026-10-22/25** on `Nuqta_API_34` (evidence `specs/003-occasions/checklists/design-review.md` §T046–T049). Fix: `OccasionForm` `Keyboard.dismiss()` before opening a sheet (keyboard re-popped over the form after the sheet closed; bug-034). Open decision for user: selector row style (export = icon well + stacked label/value; ours = grouped-TextInput row per DESIGN §10).
- Emulator very unstable (host ~2.4 GB free RAM): stalls, one SystemUI ANR, one dev-inspector crash, one cold boot. Metro restarted (background `npx expo start --dev-client --port 8081 --clear`). Device left Arabic, light, signed in as T015 A.
- DEV test data (user A): active فرح إسلام (engagement, notes "Line one/Line two"), سبوع ندى, كتب كتاب كريم; archived فرح إسلام (wedding), Offline test, Toast test, + 12 `RLS test …`.
- Checks after fix: tsc 0, eslint 0, jest 310 passed / 26 skipped, prettier clean.

### (done) 003 Occasions T044–T045 entry

- **T044 DONE**: `tests/integration/occasions/rls-isolation.test.ts` (relative import — Node runner has no `@/` alias); `npm run test:integration` 3 suites / 26 passed (occasions 11, persons 11, auth 4). Left on DEV: 12 archived `RLS test …` occasions + 7 archived persons (test user A). Pre-existing data md5 unchanged.
- **T045 DONE**: advisors — 0 occasions findings; pre-existing only (rls_auto_enable definer ×2, leaked-password off, profiles initplan ×4), untouched.
- `npm test` now 3 skipped suites / 26 skipped (live suites without env), 310 passed.
- Next: T046 quickstart §5 Arabic, T047 Stitch visual + §54 checklist, T048 dark/English/user B, T049 Persons regression; then T050.

### (done) 003 Occasions T044 entry

- **T043 DONE 2026-10-22**: 0006 → `20261022104835`, 0007 → `20261022104852` on Nuqta DEV (MCP). Structure/policies verified exactly per contract; persons/profiles/auth.users/old policies md5 unchanged; occasions 0 rows. Evidence `specs/003-occasions/checklists/design-review.md` §T043. A rolled-back runtime archive check (DO block as authenticated) was **declined by the user** — don't retry; runtime behavior = T044.
- Org now lists 3 projects (Nuqta active; EventPay, No2oot inactive) — always target the `.env` ref.
- Then T045 advisors, T046–T049 emulator (app can now load Occasions on DEV), T050.

### (done) 003 Occasions T043 entry

- **T041 + T042 DONE 2026-10-22** (evidence `specs/003-occasions/checklists/design-review.md` §T041/§T042). One fix: `DatePickerSheet` required `todayLabel` prop + key `date.today` (today state announced). Checks: tsc 0, eslint 0, jest 46/2 suites, 310 passed / 15 skipped; tests typecheck clean; prettier clean on changed code (DESIGN.md + untouched i18n JSON warnings pre-existing; `tasks.md` warns too — Spec Kit file, only checkboxes edited, not reformatted). No auth file in diff.
- Then: T044 live RLS suite (write + run), T045 advisors, T046–T049 emulator, T050 wrap-up — each needs explicit approval.

### (earlier) 003 Occasions Phase 8 entry

- **Phases 3–7 DONE 2026-10-22 (T025–T040 `[X]`)**, user approved Phase 1–2 extra keys, English zero badge, FormSelector pressed ring. Hooks `useOccasions`/`useOccasion`/`useSaveOccasion`/`useArchiveOccasion` in `src/features/occasions/useOccasions.ts`; `OccasionForm.tsx` (FormScreen + type BottomSheet/OptionList + DatePickerSheet, local sheet state); routes `(tabs)/occasions.tsx`, `occasion/new.tsx`, `occasion/[id]/index.tsx` (details + delete Dialog), `occasion/[id]/edit.tsx`; tabs layout: occasions routed, coming-soon = transactions + settings. Tests `tests/integration/occasions/occasions-{create,list,detail,update,archive}.test.ts` (28, incl. 200-row search smoke < 50 ms).
- Fix during work: `total` copy interpolates `{{n}}`, not `{{count}}` (count would hit i18next plurals / Intl.PluralRules, R8) — contract said `({{count}})`; text unchanged.
- Evidence: tsc 0, eslint 0, prettier clean on changed files, jest 46 passed / 2 skipped suites, 310 passed / 15 skipped; tests typechecked with scratch tsconfig (clean); `expo export --platform android` bundles. NOT verified: any rendered screen (no RNTL) — gated T046–T049; migrations 0006/0007 not applied, so the app's Occasions tab will error on DEV until T043.
- Next: Phase 8 — T041 audit, T042 checks (ungated); then gated T043 apply → T044 live RLS → T045 advisors → T046–T049 emulator.

## (done) 003 Occasions Phase 3 (US1 Add, T025–T028)

- Branch `feature/003-occasions` created from `master` 2026-10-22 (user request; uncommitted `.wolf/*` + `specs/003-occasions/` carried over). Nothing staged/committed.
- **Phases 1–2 DONE (T001a–T024 `[X]`)**: DESIGN.md §10 FormSelector/date selector/FormScreen, §16 OccasionRow, §19, §22, §28 NotesCard, §33 Occasions List + Occasion Details, §34; migrations `0006_create_occasions.sql` / `0007_occasions_rls.sql` written (**NOT applied**); `src/types/occasions.ts`; i18n `occasions` ar/en + registered; `jest.integration.config.js` testMatch (suite file itself is T044, gated); `src/lib/dates.ts`; `src/features/occasions/{schemas,occasionTypes,search,useOccasions}.ts` (useOccasions = base: keys, count seam, query/mutation options, error key — use-case hooks come with US1–US5); `src/services/occasions/occasionsRepository.ts`; `tests/helpers/fakeOccasionsBackend.ts`; DS `FormScreen`, `NotesCard` (extracted, Persons swapped), `FormSelector`, `OptionList`, `DatePickerSheet`, `OccasionRow`.
- Evidence: tsc 0, eslint 0, jest 41 passed / 2 skipped suites, 282 passed / 15 skipped (was 233); prettier written on changed files; Persons diff = swap only (`specs/003-occasions/checklists/design-review.md` §Persons regression). Fake backend + repository exercised once by a scratch test (deleted; T025/T029 add permanent ones).
- Decisions made in implementation (flag at review): English dates via `en-GB` (`12 July 2025`); en has `row.transactions_zero` too (explicit zero key also used in English); extra keys `searchClear`, `form.close`, `form.typeSheetTitle`, `form.selectHint`, `date.sheetTitle`, `date.close`; DatePickerSheet takes `navigationLabels` prop; FormSelector shows focus ring while pressed.
- Not verified: any rendered screen (no RNTL; gated T046–T049), Hermes Intl date/weekday output.
- Next: user approves → Phase 3 (T025 test, T026 `useSaveOccasion`, T027 `OccasionForm`, T028 `occasion/new.tsx`). Gated later: T043 apply 0006/0007, T044 live RLS, T045 advisors, T046–T049 emulator.

---

## ✅ Done

Each entry says how far it is proven: **committed**, **implemented** (code exists), or **verified** (a check actually ran and passed).

- **001-authentication Phase 1 (Setup, T001–T004)** — implemented and verified by tooling: Expo SDK 57 + TS strict, eslint/prettier, approved stack installed, `.env.example` + local `.env` use `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. `tasks.md` checkboxes for T001–T004 are still `[ ]` (stale, not corrected).
- **001-authentication Phase 2 (Design-System Foundation, T005–T012)** — committed in `d8596ff`: tokens, Button, TextInput, Dialog, AppHeader, Toast. Implemented only: no tests, not compared against `files/design/DESIGN.md` since, and no production screen imports the five components yet (only `tokens`).
- **001-authentication Phase 3 (Foundational, T013–T024)** — **committed** in `9831f10` (local only, not pushed): `profiles` migration + RLS policies, `Profile`/`Session` types, i18n auth namespace + i18next init, Supabase client (AsyncStorage-backed), `authRepository.getSession()`/`signOut()`, `useAuth`, `routeGuard`, `(auth)`/`(app)` layouts wired to the guard, static Welcome shell, `nuqta://` scheme in `app.json` (documented in `research.md`).
- **Stabilization pass 2026-10-12** — reverted an accidental typo in `.specify/memory/constitution.md`; removed unused `expo-sqlite` (dependency + `app.json` plugin; it was outside the approved stack and nothing imported it).

- **T019/T020 corrections 2026-10-13** — implemented and verified by mocked tests, **committed** in `3251f6f` (local only, not pushed): `signOut` is `scope: 'local'` (FR-009); `getSession()` returns `null` only for signed-out/invalid and throws a typed `AuthRepositoryError` (`network` / `server_error`) otherwise; `useAuth` reads one shared TanStack Query entry (`['auth','session']`), so both layout guards and screens agree; the guard has an `error` destination with a localized retry state; `QueryClientProvider` mounted in `src/app/_layout.tsx`. Tests: `tests/unit/auth/authSession.test.ts`.
- **T019/T020 SDD alignment 2026-10-13 (second pass)** — implemented and verified by mocked tests, **committed** in `3251f6f` (local only, not pushed). User-approved decisions, now written into the SDD docs: `contracts/auth-service.md` `getSession()` (null = signed-out/confirmed invalid; `network`/`server_error` thrown; a profile-request 401 alone is not invalid), `spec.md` Edge Cases (session check that cannot complete → localized error + manual retry, no auto-retry), `research.md` §Auth route guards, `plan.md` (new file + `session.*` keys), `DESIGN.md` §43 "Session check", `tasks.md` T019/T020/T022 wording. Code: on a profile 401 `getSession()` calls `supabase.auth.refreshSession()` once and repeats the request — `null` + local sign-out only if the auth server rejects the refresh; auth-server 5xx (incl. retryable 502/503/504) is `server_error`, status 0 is `network`; loading + error/retry UI lives once in `src/features/auth/SessionCheckView.tsx`; `session.checkFailed` copy no longer blames the internet connection (it also covers `server_error`).

- **Phase 4 dependency decisions 2026-10-13** — documentation only, **not committed**: ADR-019 (`expo-web-browser` for Google OAuth), ADR-020 (Jest + `jest-expo` runner; React Native Testing Library deferred) and ADR-021 (PKCE S256 via `expo-crypto`) accepted in `specs/decisions.md`; `specs/architecture.md`, `specs/testing-strategy.md`, `research.md`, `contracts/auth-service.md` and `tasks.md` (T027, T041) aligned. Nothing installed, no code changed.

- **T027 + T025/T026/T030 (US1 repository layer) 2026-10-13** — implemented and verified by mocked/local tests, **not committed**. `expo-web-browser ~57.0.3` + `expo-crypto ~57.0.4` installed (`expo install` also added the `expo-web-browser` config plugin to `app.json`). `supabaseClient.ts`: `flowType: 'pkce'` + partial `expo-crypto` adapter, fails closed. `authRepository.signInWithGoogle()`: S256 check before the browser opens, one code exchange, `ON CONFLICT DO NOTHING` profile bootstrap, typed `cancelled`/`network`/`provider_error`/`server_error`, local sign-out if the bootstrap fails. Tests: `tests/unit/auth/pkce.test.ts` (real auth-js, placeholder URL, no network), `tests/unit/auth/profileBootstrap.test.ts`, `tests/integration/auth/google-sign-in{,-cancel}.test.tsx`, shared fake in `tests/helpers/fakeAuthBackend.ts`. `tasks.md`: T025/T026/T030 `[X]`; **T027 left `[ ]`** — code done, but real OAuth, the real RLS insert and S256 on a device have never run.

- **T028 + T029 (US1 Welcome button, error copy) 2026-10-13** — implemented, logic verified by mocked tests, **not committed**, `tasks.md` boxes **not ticked** (SDD edits need approval; T028 has never been rendered or run on a device). `useAuth()` now also returns `signInWithGoogle` / `signingIn` / `signInErrorKey`; success writes the result into the `['auth','session']` entry (`googleSignInMutationOptions`), so the guards redirect into `(app)`. `googleSignInErrorKey` maps `cancelled` / `network` / everything else to `welcome.google.errors.{cancelled,network,provider}` (ar + en). `welcome.tsx`: identity in the upper area, bottom action area with the shared `Button` and an inline localized error (DESIGN.md §37). Tests: `tests/unit/auth/googleSignInAction.test.ts`.
- `app.json` `expo-web-browser` plugin entry: a no-op without options (it only acts on `experimentalLauncherActivity`). Not required by the approved implementation; left in place, awaiting a keep/remove decision.

### Verification state (2026-10-13)

| Check | Result |
|---|---|
| `npm run typecheck` | Passed (exit 0). `tsconfig.json` includes only `src`, so `tests/` is not typechecked by this script; `tests/unit` was typechecked once with a scratch tsconfig (exit 0). |
| `npm run lint` | Passed (exit 0). |
| `npm test` (Jest) | 69 executed, 69 passed, 0 failed, 4 skipped (the T015 RLS suite). All 69 are mocked or local; none touch Supabase. No test renders a component (`SessionCheckView`, the layouts and `useAuth()` itself are unrendered — no component-testing library installed). `tests/` typechecked with a scratch tsconfig: clean except pre-existing errors in `rls-isolation.test.ts` (untyped client). |
| `npx expo-doctor` | 20/21 (run 2026-10-12). Patch mismatches: `expo`, `expo-constants`, `expo-linking`, `expo-router`. |
| Android JS bundle | `expo export --platform android` succeeds (bundling only, dummy env values). |
| App launched on device/emulator | **Done 2026-10-13, Expo Go only** (`Nuqta_API_34`, placeholder Supabase env, Metro on :8082). Observed: signed-out launch lands on Welcome; Arabic title `نقطة` and the `المتابعة باستخدام Google` button render (button clickable, accessibility label set); no JS errors or warnings. Device layout direction is LTR (`ldltr`) — RTL not forced. **Not observed:** button press, error text, the session-check error/retry state, anything involving Supabase or Google, a development build. |
| Supabase migrations applied | **Schema live, history not tracked** (checked 2026-10-15 via Supabase MCP, dev project `<project-ref>`): `public.profiles` exists, RLS enabled (not forced), 4 policies `profiles_{select,insert,update,delete}_own`. `list_migrations` returns `[]` — `0001`/`0002` not recorded as applied; live policies not diffed against the repo SQL. |
| RLS isolation (T015) | **Verified 2026-10-15: 4 passed, 0 failed, 0 skipped** against dev project `<project-ref>`, publishable key only (secret key unset). (a) own read ok; (b) cross read → `null`, no error; (c) cross update → 0 rows, B unchanged; (d) foreign-id insert → `42501`. DB after: 2 profiles (A, B), 0 tampered rows. The test-file fix (42501 check, checked bootstrap) is **uncommitted**. **Runs only with a temporary out-of-repo config** — under the project `jest-expo` preset it fails in setup (`"undefined" is not valid JSON`: jest-expo installs `expo/fetch` with a stubbed native module). Temporary config: `{"rootDir":"<repo>","testEnvironment":"node","testMatch":["<rootDir>/tests/integration/auth/rls-isolation.test.ts"],"transform":{"\\.[jt]sx?$":"babel-jest"},"transformIgnorePatterns":["/node_modules/(?!expo/virtual/)"]}`; env loaded shell-only: `set -a; . ./.env.test.local; set +a; npx jest --config <file> --forceExit` (`--forceExit`: open handles, likely supabase-js refresh timers). Test users: dedicated, email-confirmed, created via Auth Admin API; credentials only in Git-ignored `.env.test.local`; admin key only in Git-ignored `.env.admin.local`. |

---

## 🚀 Next phase

### (done — see top) 003 Occasions — `/speckit-analyze` remediated 2026-10-22: READY for `/speckit-implement` (51 tasks T001a–T050; 0 critical/high)
- Applied I1 (spec FR-014 + Assumption allow approved B2 extraction), D1 (T001a DESIGN.md docs task), U1 (T031 explicit zero key `row.transactions_zero`, T046 device check; research R8), L1 (spec status Approved), L2 ([P] T018/T019, T023 after T007), L3 (T029 200-row search smoke, T047 DESIGN §54 checklist). Re-analysis clean.
- Implementation needs user's explicit request incl. branch `feature/003-occasions` (Git write).

### 003 Occasions — `/speckit-tasks` DONE 2026-10-22: 50 tasks (T001–T050), awaiting approval to implement
- B1 = A (custom DatePickerSheet, no dep, Sat/Sun week start, clear), B2 = A (extract FormScreen + NotesCard, Persons swap T018/T019 approved, no visible change), R3 icons approved — recorded in plan/research/contracts/quickstart.
- Phases: 1 Setup T001–T006 · 2 Foundational T007–T024 (incl. B2 extraction + Persons no-regression T020) · US1 Add T025–T028 · US2 List/tab T029–T032 · US3 Details T033–T035 · US4 Edit T036–T037 · US5 Archive T038–T040 · Polish/gated T041–T050 (⛔ T043 apply 0006/0007, T044 live RLS G1–G12, T045 advisors, T046–T049 emulator + Stitch visual + Persons regression).
- Next: user approves → `/speckit-analyze` (pipeline step) or `/speckit-implement`. No code/migrations/branch yet.

### 003 Occasions — `/speckit-plan` DONE 2026-10-22, awaiting review (no tasks/code/migrations/branch/commit)
- Artifacts: `specs/003-occasions/{plan,research,data-model,quickstart}.md`, `contracts/{rls-policies,occasions-service,ui-screens}.md`.
- Design: table `occasions` (title 1–100, type text check 6 keys, `occasion_date date` null, notes ≤500, archived_at) migrations 0006/0007 (not written yet — tasks phase); RLS = persons pattern; new shared `OccasionRow`, `FormSelector`, `OptionList`, `DatePickerSheet`; count seam `occasionTransactionCount()`=0; reuse persons `guardedMutate`/`useMutationToast`/`matchesSearch` unchanged; tabs layout + i18n index + jest.integration config touched.
- **Blockers for user:** B1 date picker (a: custom DatePickerSheet no dep — recommended; b: @react-native-community/datetimepicker, device-locale dialog). B2 notes card + form layout inline in Persons (a: extract FormScreen/NotesCard + migrate Persons, needs exception — recommended; b: Occasions-only shared, Persons later refactor).
- Also for approval: agent-written copy + English type labels; icons Gem/Baby/Gift/CalendarHeart; week start Sat(ar)/Sun(en).
- Next: user answers B1/B2 → `/speckit-tasks`.

### 003 Occasions — spec CLARIFIED 2026-10-22 (Q1 A archive, Q2 A six fixed types no custom, Q3 A Occasion Details screen, type unselected+required); `/speckit-clarify` 0 questions; checklist 16/16. Next: user approval → `/speckit-plan`. (Open-Qs lines below are superseded.)

### 003 Occasions — `/speckit-specify` DONE 2026-10-22, awaiting user approval (nothing committed, no branch)
- On `master` (8082321, Persons merged). Next roadmap feature = Occasions (#3; depends only on Auth + Persons-era DS/nav shell).
- Created `specs/003-occasions/spec.md` + `checklists/requirements.md`; `.specify/feature.json` → `specs/003-occasions`. Branch `feature/003-occasions` NOT created (git write needs explicit request).
- Open Qs (markers in spec): Q1 removal = archive vs permanent delete (linked tx → no occasion); Q2 fixed type list (product.md vs exports' `عقد قران`; "custom" = `أخرى` or typed); Q3 row tap → new Occasion Details screen vs Edit form directly.
- Defaults taken (overridable): date starts empty; type preselected; formatted dates; row count badge = real derived tx count (zero state); search title only; notes ≤500; no filter control; enabling Occasions tab is only nav-shell touch.
- Next: user answers Q1–Q3 → `/speckit-clarify` → `/speckit-plan`. No plan/tasks/code yet.

### 002 Persons — scope revision (Stitch elements) DONE 2026-10-21/22 — NOT committed, NOT merged
- User changed product decision: Stitch exports = functional reference. DA1–DA6 revised (spec §Clarifications 2026-10-21); DA7 kept. User answers: relationship = free-text field (max 50) between phone and notes; row caption = relationship only; unbuilt tabs = dimmed + `هذه الميزة قريباً` toast; tune = reusable BottomSheet with 4 balance filters (Apply/Clear/Close), chips synced. Record-transaction CTA still hidden.
- SDD updated: DESIGN.md (§13, §16, §19, §20 FilterChips, §22, §27, §28, §32), spec, plan, research R17–R19, data-model, contracts (persons-service, rls G12, ui-screens), quickstart steps 14–18, tasks Phase 9 T069–T092.
- Code: migration `0005_persons_relationship_notes.sql` (additive, checks); types/schema/repo/fake backend; `search.ts` filterPersons/countByStatus; new DS `FilterChips`, `SegmentedControl`, `BottomSheet`; extended `SearchInput` (filter action + start-edge textAlign), `PersonRow` (caption), `TextInput` (grouped multiline), `BottomNavigation` (comingSoon); tabs layout (5 tabs + toast); `src/lib/useTimedFlag.ts` (TOAST_MS); `callPerson.ts` (Linking tel:); screens list/details/form/edit; i18n ar/en.
- **0005 applied to DEV 2026-10-22** (user-approved; version 20261021134413): columns + checks verified, policies unchanged, 13 rows intact, advisors no new persons warning. `npm run test:integration` 15/15 (G12 incl.).
- Checks: tsc 0, eslint 0, jest 35 suites / 233 passed / 15 skipped; prettier clean on changed files. Device pass recorded in `checklists/design-review.md` (Arabic light+dark, English LTR reverted). Fixes during pass: toast z-order (bug-029), SearchInput RTL align, sheet handle dark contrast.
- Test data: T015 user A's `Ahmed Ali` now has relationship `Close friend`, notes `Line one\nLine two`. Device: Arabic, light, signed in as T015 A.
- **Pre-commit fixes 2026-10-22 (approved Phase 9, not committed):** keyboard fix — `PersonForm` root = RN `KeyboardAvoidingView` padding, offset `-insets.bottom` (edge-to-edge ignores adjustResize); device-verified Add/Edit, ar RTL light+dark, en LTR (reverted), recorded in `checklists/design-review.md`. `specs/security.md` §Privacy now lists name (required) + optional phone/relationship/notes, owner-only. Checks: tsc 0, eslint 0, jest 233 passed / 15 skipped, prettier clean. Live RLS not re-run, Supabase untouched.
- Known, unrelated: empty-field placeholder blank after live theme switch (pre-existing).
- **COMMITTED 2026-10-22 `e29c018`** "feat(persons): align Stitch UI and extend person details" on `feature/002-persons` (local, not pushed): 42 files. Excluded: `.wolf/*`, `CLAUDE.md`.
- **MERGED 2026-10-22 into `master` (local fast-forward f5406e0..e29c018, not pushed).** `feature/002-persons` kept; project-context files (`CLAUDE.md`, `.wolf/{STATUS,cerebrum,memory}.md`) sanitized (test-account emails/IDs, project ref, local paths removed) and committed on `feature/002-persons` after the merge — master needs one more merge to pick that up. Auth T040/T041/T042/T079 still `[ ]`. Next: push only on user request; then next feature (Transactions) when user starts it.

### 002 Persons — DS consistency audit 2026-10-21 (pre-commit, not committed)
- Audit Auth + Persons: Button/TextInput/AppHeader/Dialog/Toast/EmptyState/SearchInput/PersonRow/Badge/BalanceSummary/FormGroup/BottomNavigation all shared; `Pressable`/RN `TextInput`/`Modal` used only inside `src/design-system/`; no hex or numeric style values outside `tokens.ts`; all colours via `useColors()`; no left/right in screens.
- Fixed: Home tab placeholder `nuqta` Text had no typography/`fontFamily` (Tajawal missing) → `typography.body` + `fontFamily`. Hardcoded Latin `nuqta` string left (pre-existing placeholder, needs copy decision).
- Add Person dark re-captured on device (old screenshot was in a previous session scratch): matches Stitch `add_edit_person` minus approved-removed notes field. No visual fix needed.
- Checks: tsc 0, eslint 0, jest 35 suites / 223 passed / 14 skipped; prettier diff on edited file = CRLF only. Device left signed in as T015 A, light mode.
- **COMMITTED 2026-10-21 `d30f92b`** on `feature/002-persons` (local, not pushed): 112 files. Excluded by user choice: `CLAUDE.md` (workflow rules), `.wolf/*`. Next: push/PR/merge only on user request; then next feature (Transactions).

### 002 Persons — UI alignment pass vs Stitch 2026-10-21 (not committed, awaiting review)
- Fixed (device-verified Arabic light+dark unless noted): grouped `TextInput` value aligned to start edge (Latin names jumped left); `PersonRow` pressed tint `background` (was hiding `خالص` badge; code-level); `SearchInput` icons 20px; `(auth)/_layout.tsx` redirect `/(app)` → `/(app)/(tabs)` (tsc TS2322 after typed routes regenerated; same destination). Recorded in `specs/002-persons/checklists/design-review.md` §Rendered pass; buglog 026–028.
- **Font switched to Tajawal 2026-10-21 (approved DS change, not committed):** `assets/fonts/Tajawal/` (google/fonts ofl Regular/Medium/Bold + `OFL.txt`); `assets/fonts/NotoSansArabic/` deleted. app.json family `Tajawal` (400 Regular, 500 Medium, 600+700 Bold). `src/i18n/index.ts` exports `appLanguage`; `tokens.fontFamily` = `'Tajawal'` only for Arabic. DESIGN.md §8 font rule added; spec.md / research.md / ui-screens.md font mentions updated. Prebuild + APK rebuilt (npm scripts reverted again). Emulator crashed once mid-session (cold-booted, ANR "Wait", app relaunched). Device-verified Arabic light+dark: List, Details, Add, Edit, Account, Welcome, Sign In (signed out + back in as T015 A). Checks: tsc/eslint 0, jest 223 passed/14 skipped, expo-doctor, Gradle OK.
- (superseded by Tajawal) **Noto Sans Arabic bundled 2026-10-21 (user approved option A, not committed):** `assets/fonts/NotoSansArabic/` = official notofonts v2.013 hinted TTF Regular/Medium/SemiBold/Bold + `OFL.txt`. `expo-font ~57.0.4` direct dep (`npx expo install`; lockfile +1 line) + `app.json` plugin with Android `fontDefinitions` (one family `NotoSansArabic`, weights 400/500/600/700 → `res/font` XML + `ReactFontManager.addCustomFont` in MainApplication; native, no runtime load/splash). `tokens.fontFamily = 'NotoSansArabic'`; `fontFamily` added to every text style (23 files via scratch script + `SessionCheckView` manual). `expo prebuild` regenerated gitignored `android/` and rewrote `android`/`ios` npm scripts → reverted. Debug APK rebuilt + installed; Metro restarted (old pid 11448 hung) — background `npx expo start --dev-client --port 8081 --clear`. Device-verified Arabic light+dark: List, Details, Add, Edit, Welcome, Sign In, Account (signed out + back in as T015 A). Remaining: Latin letters → system Roboto; ASCII digits now Noto digits; input text ~3dp above icon centre (metrics; `includeFontPadding:false` no effect, reverted). Placeholder vanished once after a hot-reload style update (dev-only observation; theme switch on new build fine).
- Search placeholder theme-switch bug: not reproducible as persistent (blank for one frame only).
- Checks: tsc 0, eslint 0, jest 35 passed/2 skipped suites, 223 passed/14 skipped; prettier clean on changed files (auth layout = CRLF only).

### Emulator AVD moved to D: 2026-10-21 (blocker cleared)
- `Nuqta_API_34` data moved to a larger local drive (robocopy, userdata kept; both `.ini` files repointed; old copy deleted). Cold boot verified: `com.nuqta.app` still installed, AsyncStorage session intact. Boot: Bash `run_in_background` `emulator -avd Nuqta_API_34 -no-snapshot-load -no-boot-anim -no-audio -gpu swiftshader_indirect`.

### 002 Persons — emulator acceptance DONE 2026-10-21 (T024, T065, T067, T068 ticked; all 002 tasks `[X]`, nothing committed)
- Device `Nuqta_API_34` (D:), debug APK, DEV project. T024: signed-in launch + sign-in redirect land on `(tabs)` Home; Account opens. T067 Arabic (email test user "E"): quickstart §5 steps 1–10, 12, 13 pass — `٠١٠١٢٣٤٥٦٧٨` stored `01012345678`, `احمد` finds `أحمد`, validation errors, edit, archive (Cancel/Confirm), airplane inline error + retry → 1 row; dark theme OK; user B (T015) sees none of A's persons. T065: Welcome/Sign In/Create Account/Account fine light+dark. T068: temporary `lng: 'en'` → all English LTR, mirrored chevrons; reverted to `'ar'` (verified).
- Findings (not fixed): search placeholder vanished on the list right after a live light→dark switch (fresh mount in dark is fine; likely `placeholderTextColor` not re-applied); `Ahmed` row for user E was created 11:21 local by someone typing in the emulator, not by the agent.
- Test data left: user E persons Ahmed, محمد, أحمد, Offline (active) + محمود (archived); T015 A got `Sara` (active). Device now signed in as T015 A (user E session was signed out for step 13; its password isn't known to the agent). Gboard has an Arabic (Egypt) layout added.
- Metro restarted this session (old pid 39216 had a dead watcher): background `npx expo start --dev-client --port 8081 --clear`.
- Next: user review → commit on user request; then next feature.
- User approved walkthroughs. Fresh Metro started on 8081 (killed stale 2026-10-20 Metro, PID 132) against `.env` DEV; existing debug APK launched → bundle loaded → native SIGSEGV `MountingCoordinator::pullTransaction` (no JS error; same as wedged-emulator bug). Cold boot (`adb emu kill`, `-no-snapshot-load`) refused: **C: has 0 GB free** ("not enough disk space to run avd"). buglog bug-025.
- Need user to free C: (candidates: `%LOCALAPPDATA%\Temp` 5.9 GB, AVD snapshots 8 GB, `.gradle\caches` 3.4 GB, npm-cache 2.8 GB). Then: boot `Nuqta_API_34` from Bash `run_in_background`, `adb reverse tcp:8081 tcp:8081`, launch `com.nuqta.app/.MainActivity`, walk quickstart §5. No code changed, no tasks ticked.

### 002 Persons — DB applied + verified on DEV 2026-10-21 (T063, T064, T066 done)
- Project `<project-ref>` ("Nuqta", only Nuqta project in org; `.env` + `.env.test.local` point to it). Pre-check: no persons objects, no `moddatetime`, migration history empty.
- T063: `0003_create_persons` + `0004_persons_rls` applied via MCP `apply_migration` (history versions `20261021073147`, `20261021073155`). Verified live: columns/defaults, name+phone checks, FK `profiles(id) on delete cascade`, `persons_user_id_idx`, `persons_set_updated_at` (moddatetime), RLS on (not forced), 3 policies exactly per contract, no delete policy.
- T064: no new persons warning — only INFO `unused_index persons_user_id_idx` (fresh table). Pre-existing: WARN `auth_rls_initplan` ×4 on `profiles` (0002 uses bare `auth.uid()`), WARN `rls_auto_enable()` SECURITY DEFINER executable by anon/authenticated (Supabase's auto-enable-RLS event trigger `ensure_rls`, not from repo), WARN leaked-password protection off. None changed.
- T066: `npm run test:integration` 2 suites / 14 tests passed (auth profiles a–d, persons G1–G11). Leaves 6 archived persons owned by test user A (suite archives, never deletes).
- Open: T024, T065, T067, T068 (emulator). Next: emulator walkthroughs on user approval.

### 002 Persons — Phase 8 local checks T057–T062 done 2026-10-21 (not committed)
- Phases 5–7 approved 2026-10-21 (not-found "Back to Persons" fallback, `Dialog.errorText`, all Arabic copy).
- T057 `tests/unit/persons/i18nParity.test.ts` (ar/en key parity + non-empty, common + persons). T058 audit: no hex, no stray literals, Lucide only, only the back arrow is directional (mirrored); every `t()` key resolves. T059: AppHeader/Button/TextInput/Dialog new props optional, default branches unchanged; no `(auth)`/`account`/auth service/test file modified. T060/T062 recorded in `specs/002-persons/checklists/design-review.md` (code-level; no rendered screen). Fixes from T060: detail/form header title → headline size bold (was title 22 for detail); BalanceSummary currency → secondary bold.
- T061: typecheck + lint clean; `npm test` 35 passed / 2 skipped suites, 223 passed / 14 skipped tests. Prettier: Persons files clean except CRLF working-copy endings (git autocrlf) and one pre-existing auth-era `extends Pick<…>` layout in TextInput.tsx.
- Open: T024, T063–T068 (gated: migrations, advisors, emulator, live RLS). Next: user approval for T063.

### 002 Persons — Phases 5–7 (US3 details, US4 edit, US5 archive) implemented 2026-10-21 (approved 2026-10-21, not committed)
- Phase 4 approved by user 2026-10-21 (T036/T037 stay checked; Arabic empty/no-results/loadFailed strings approved; T024 stays open until emulator check).
- Done `[X]`: T039–T056. Repo `getPerson`/`updatePerson`/`archivePerson` (archive: `.select('id')`, 0 rows → `not_found`). Hooks: `personDetailQueryOptions`, `usePerson(id)`, `useSavePerson(id?)` (create or update), `archivePersonMutationOptions` + `useArchivePerson(id)` (success → `router.dismissTo('/persons')`). New `src/features/persons/useMutationToast.ts` (3 s success toast, extracted from list; used by list save+deleted toasts and details save toast). New `src/design-system/BalanceSummary.tsx` (§17). Routes `person/[id]/index.tsx` (detail header + Pencil edit, BalanceSummary, history EmptyState, bottom destructive-outline `حذف الشخص` → Dialog; hidden for archived) and `person/[id]/edit.tsx`. `Dialog` gained optional `errorText` (default rendering unchanged — check in T059). List rows navigate to details.
- Interpretations to confirm: `not_found` (details load, edit load/save) shows `errors.notFound` + button `details.backToList` (extra key, not in task list) instead of auto-navigation; currency label `common:currency.<code>` with code fallback. Agent-written copy (needs approval): `details.back/edit/backToList`, `history.empty.*`, `delete.*`, `toast.deleted`, `errors.notFound`.
- Verified: `tsc` clean, `eslint .` clean, prettier clean on changed files, `npx jest` 34 passed / 2 skipped suites, 219 passed / 14 skipped tests; `expo export --platform android` bundles. NOT verified: any rendered screen on device (gated Phase 8). Repo-wide `prettier --check` flags 58 untouched files (CRLF line endings, pre-existing).
- Next: user review → Phase 8 (T057+). T024 still open. Migrations 0003/0004 NOT applied.

### 002 Persons — Phase 4 (US2 browse/search) implemented 2026-10-21 (approved 2026-10-21, not committed)
- Done `[X]`: T033–T038. New `src/features/persons/search.ts` (`normalizeForSearch`/`matchesSearch`, R11), `src/design-system/SearchInput.tsx` (§20, no filter slot), `persons.tsx` gets search + loading (inline ActivityIndicator) / load error (message + retry, no auto-retry) / empty (EmptyState + add) / no-results (EmptyState + clear); section header + footnote only with rows. Save Toast auto-dismisses after 3 s (`SAVED_TOAST_MS`, Persons only; shared Toast untouched). i18n `searchPlaceholder, searchClear, empty.*, noResults.*, loadFailed, retry` (copy for empty/no-results/loadFailed is agent-written, not from exports).
- Tests: `tests/unit/persons/search.test.ts`, `tests/integration/persons/persons-list.test.ts` (fake backend).
- Verified: `tsc` clean, `eslint .` clean, prettier clean on changed files, `npx jest` 31 passed / 2 skipped suites, 204 passed / 14 skipped tests; `expo export --platform android` bundles. NOT verified: rendered screen / 3 s toast on a device (no screen-render test exists; gated emulator step), Hermes `localeCompare`.
- T024 still `[ ]` (device redirect/Account check). Next: user review → Phase 5 (US3 T039+), not started.

### 002 Persons — Phases 1–3 implemented 2026-10-20 on branch `feature/002-persons` (not committed)
- Branch created by user request (`git switch -c`, uncommitted work carried over). Nothing staged/committed.
- Done `[X]`: T001–T023, T025–T032 (31 tasks). **T024 open**: tabs layout + Home move coded, but the guard redirect / Account-button check needs a device run (gated).
- Files: migrations `0003_create_persons.sql`, `0004_persons_rls.sql` (NOT applied); `src/lib/{balance,money}.ts`; `src/features/persons/{schemas.ts,usePersons.ts,PersonForm.tsx}`; `src/services/persons/personsRepository.ts`; `src/types/persons.ts`; design-system new `FormGroup, Badge, PersonRow, EmptyState, BottomNavigation` + opt-in extensions to `AppHeader` (variant root/detail/form, `HeaderIconAction`), `Button` (icon, compact), `TextInput` (grouped, leadingIcon, ltrDigits); routes `(app)/(tabs)/{_layout,index,persons}.tsx`, `(app)/person/new.tsx`; i18n `common` + `persons` (ar/en); tests unit lib/persons, `tests/integration/persons/{persons-create,rls-isolation}.test.ts`, `tests/helpers/fakePersonsBackend.ts`; `jest.integration.config.js` testMatch.
- Verified: `tsc` clean, `eslint .` clean, `npx jest` 29 passed / 2 skipped (both live RLS suites, no env) / 190 tests; `expo export --platform android` bundles. NOT verified: any screen on a device (gated T063+), Hermes Intl output.
- Next (superseded by Phase 4 entry above). Gated: T063 apply migrations etc. Deferred D1 balance wording before Transactions. Auth T040/T041/T042/T079 untouched.

### Session 2026-10-20 (afternoon) — real recovery link + test-account rebuild (not committed)
- **REAL-EMAIL TESTING STOPPED (user order 2026-10-20):** blocked by Supabase 429 `over_email_send_rate_limit`. T040/T041/T042/T079 stay `[ ]` (deferred). T055/T059/T060 re-ticked `[X]` after evidence reconciliation (user-requested). No resend/sign-up retry/deletes/settings changes. Next roadmap feature = 002 Persons (`specs/README.md` order) — no spec/plan/tasks exist; needs user to start `/speckit-specify`.
- **T055 / T059 / T060 VERIFIED + ticked `[X]`:** (T059 expired-link path: real 12:08 link → localized expired error + "طلب رابط جديد" → forgot-password.) recovery email requested on emulator 12:13:04 UTC → link fired via `adb am start` (from scratch file, never printed) → `/verify` 303 → `/token grant_type=pkce` 200 provider `recovery` → `reset-password.tsx` → new password (session scratch only, never in repo) → `PUT /user` 200 + `/logout` 204 → sign-in screen → signed in with new password → `(app)`.
- **First link (12:04 email) failed:** user pressed submit twice; 2nd `/recover` 429 still created a newer flow_state, auth-js deleted its verifier → `/verify` bound code to latest flow → local `AuthPKCECodeVerifierMissingError` → expired screen (bug-020, cerebrum). No code change. Optional UX fix (disable resubmit after success) needs user OK.
- **Deleted email test user E (email-only)** after full ID/email/profile check, via in-app Account → Delete (Edge Function, JWT owner only) at 12:20 UTC → user + profile 0, Welcome Toast "تم حذف حسابك.". Remaining users: T015 A/B + the Google-linked test user G (untouched).
- **Sign-up 429 (12:24:42, 12:27:06 UTC, device submits):** `over_email_send_rate_limit`, no user row created, generic copy per contract (bug-021). User ordered: no retry yet.
- **Pending (needs user go-ahead):** re-sign-up user E's address in app (≥13:05 UTC, rate limit 2 emails/h), Resend once ≥13:14 (T040 Toast) — resend starts a new PKCE flow, so only the RESENT email's link works → user pastes it → T041/T042. Sign-up password kept in session scratch only.

### Session 2026-10-20 — real-email pass, then non-email close-out (not committed)
- **Test inbox (approved):** a Supabase project team member's address (Supabase default SMTP only delivers to team members; address not stored in the repo). Test user E created by in-app sign-up 09:56:51 UTC. Password kept out of the repo; move to `.env.test.local` if reused.
- **What happened with the emails (auth logs):** confirmation sent 09:56:51 → link opened 09:58:57 (`/verify` 303, email confirmed) but **no `/token` PKCE exchange ever reached Supabase** — redirect never entered the app (opened outside the emulator, or while the emulator was down) → re-opens 09:59:03/09:59:40 = 403 "One-time token not found". Recovery email sent 10:00:39 (expired unused). User then ordered: defer real-email tests, no retries/resends/deletes/settings changes.
- **Verified + ticked `[X]`:** T031 (mocked happy path incl. callback exchange, `sign-up.test.tsx`); T037 (real project: pending state on device, unconfirmed user, `mail.send confirmation`, 0 sessions/profiles); T038 (live scratch Jest: raw password session → `completeSignUpConfirmation()` creates the profile + defaults `ar`/`system`/`EGP`, 2nd call keeps 1 row, no-session → `link_expired_or_used`); T054 (live: known email → `/recover` 200 + `mail.send recovery`; unknown → 200, no mail; same UI); T057 (device: unknown email → inline generic success); T058 (device via `nuqta://reset-password`: mismatch inline error; submit with no recovery session → expired-link error + "طلب رابط جديد" → forgot-password).
- **Deferred (real email link must be opened ON the emulator, which holds the PKCE verifier):** T040 (pending seen on device; resend press/Toast never run — sends an email), T041 + T042 (sign-up link success path), T055 + T059 + T060 (recovery session from link), T079 (quickstart needs those). Precondition for retry: the current test account is already confirmed → T042 needs a fresh unconfirmed account (delete user E or a new address — needs user OK); default SMTP ≈2 emails/h. Procedure: user copies link (does not click) into scratch `link.txt` → `adb shell am start -a android.intent.action.VIEW -d "$(cat link.txt)"`, never printed.
- **T034 VERIFIED + ticked `[X]` (2026-10-20 11:33 UTC, user-approved rebuild):** deleted the Google-only test user (admin API, profile cascaded); admin-created confirmed email/password user G for the same Google address (no email sent; password not in repo). Device: password sign-in → `(app)`, profile created by app → sign out → Welcome → Google (Chrome reused the remembered Google session, no chooser) → `(app)`. DB after: same user, identities `email`+`google`, `providers [email,google]`, still 1 profile, `updated_at = created_at` (untouched), 1 user row for the email. Account screen shows that user's name/email. Mocked `google-links-existing-password-account.test.tsx` passes. Side effects: the old Google-only user + its profile are gone. A first sign-in attempt showed the localized network error (emulator network blipped to 3G); retry succeeded.
- **Checks:** jest 24 suites / 159 passed / 4 skipped; tsc 0; eslint 0. No code changed this session; only `tasks.md` ticks.
- **Env:** fresh Metro (`--clear`) on 8081; APK reinstalled after emulator cold boot. Live scratch Jest on Windows: `testMatch` on a scratch path finds 0 files — use `--runTestsByPath "$(cygpath -w file)" --testTimeout 60000`.

### Session 2026-10-19/20 — T041 + delete-account deploy (not committed)
- **Confirmed:** RTL fix intact (`lng: 'ar'`, `i18n.dir()` on root View / Dialog / AppHeader); baseline jest 151/4 skipped.
- **User decisions (approved):** (1) T041 contract — wrong-device link = `link_expired_or_used`; new repo method `exchangeEmailLinkCode({ code })` → `{ type: 'signup' | 'recovery' }`; written into `contracts/auth-service.md` + `tasks.md` T041 note. (2) Deploy `delete-account` + test with throwaway users. (3) Real emails: user will give an inbox address — **not given yet**.
- **Deployed:** Edge Function `delete-account` v1 ACTIVE, `verify_jwt: true`, dev project `<project-ref>`. Live script check (scratch, throwaway user): no-auth 401, anon-key 401, real user → `{deleted:true}`, `auth.users` 404, profile rows 0. Device (debug APK, Arabic): sign in throwaway → Account → Delete → Dialog → confirm → Welcome + Toast "تم حذف حسابك." → auth/profile rows 0, other 3 profiles intact → restart stays signed out.
- **Code:** `authRepository.exchangeEmailLinkCode` (auth-js `redirectType` read via narrow cast — missing from its types); `useAuth.ts` `emailLinkMutationOptions` / `useEmailLink` / `emailLinkErrorKey` (signup → `completeSignUpConfirmation()` → session entry; recovery → not in session entry, stays in `(auth)`); `callback.tsx` rewritten (Google in flight → loading; `?code=` → exchange once via module Set; `?error=` or refused code → localized error + "request new confirmation email" (→ sign-up) + "request a new link" (→ forgot-password); network/generic → retry); `callback.*` keys ar/en; `Button` label `textAlign: 'center'` (wrapped labels; code-only, not device-checked). Tests: 8 new in `tests/integration/auth/sign-up.test.tsx`.
- **Device-verified callback paths:** cold start `nuqta://callback?code=bogus` → real auth-js exchange refused → expired-link screen (RTL ok); `?error=access_denied&error_code=otp_expired` → same; both action buttons route correctly; wrong password → generic error.
- **Ticked `[X]`:** T001–T004 (tooling-verified), T074–T077, T081.
- **Checks:** tsc 0, eslint 0, jest 24 suites / 159 passed / 0 failed / 4 skipped (T015).
- **Left `[ ]` — all blocked on one thing: a real inbox address from the user** (Supabase default SMTP sends only to project team members, ~2 emails/h): T031/T037/T038/T040/T041/T042 (sign-up link success path), T054/T055/T057/T058/T059/T060 (recovery link success path), T079 (quickstart, also needs those). T034 needs a second Google account (or a confirmed email/password account with the user's Google email). Procedure once address given: sign up in app with that address → user forwards/pastes the link (or opens it on the emulator) → `adb shell am start -d '<link>'` → Chrome → `nuqta://callback?code=` → expect `(app)`; then forgot-password with same address → link → expect `reset-password` → new password → sign in.
- **Emulator:** swiftshader AVD throws repeated "Process system isn't responding" after host sleep; taps get eaten. `adb emu kill` + cold boot + tap "Wait" several times fixed it. Two Fabric SIGSEGVs (`MountingCoordinator::pullTransaction`) happened only in that wedged state. Don't send `keyevent 82` (opens RN dev menu / reloads). `adb shell input text` drops chars when slow — scratch `typefield.sh` types in 3-char chunks. Emulator background task exited at session end; relaunch from a Bash `run_in_background` task.
- Throwaway user created by script remains none (both deleted). Metro (watch mode, 8081) started this session in background.

### RTL/UI alignment fix 2026-10-19 (evening, not committed; auth tasks paused for it)
- **Root cause:** language fixed `ar`, but layout direction came only from the device (`I18nManager`, LTR on emulator) → Arabic labels/values left-aligned, Account back chevron left + pointing left, Dialog Cancel on the left, Dialog title/body left-aligned (baseline screenshots taken with the pre-fix components).
- **Fix (shared level only):** `src/app/_layout.tsx` root `View` `direction: i18n.dir()`; `Dialog.tsx` same on its Modal overlay (Modal = separate native root); `AppHeader.tsx` chevron from `i18n.dir()` instead of `I18nManager.isRTL`. No screen changed.
- **Verified on `Nuqta_API_34` (debug APK, watch-mode Metro, real project, test user A):** Arabic — Welcome, Sign-In, Sign-Up (+inline errors), Forgot, Reset (deep link `nuqta://reset-password`), Account (chevron at start pointing right, back works), Delete Dialog (Cancel at start, cancel keeps account). English (temporary `lng: 'en'`, reverted) — Sign-In, Sign-Up (+errors), Forgot, Account, Dialog all LTR. Email values keep LTR order in both. `npx jest` 151 passed / 4 skipped, tsc + eslint clean.
- **Remaining, not fixed (outside RTL scope / not mine to decide):** `(app)/index.tsx` placeholder hardcodes Latin `nuqta` (violates no-hardcoded-strings); English Dialog confirm label "Delete permanently" wraps to 2 lines and the wrapped label is start-aligned, not centered (Button `Text` has no `textAlign: 'center'`); native-stack transition direction still follows device (`I18nManager`), not language. T081 box not ticked (needs approval).

### Session 2026-10-19 (afternoon) — US3–US7 + Polish pass (not committed)
- **Ticked `[X]` (verified):** T044–T053, T056, T061–T073, T078, T080, T082.
- **Code:** `authRepository` + `signInWithPassword` (all 4xx incl. `email_not_confirmed` → `invalid_credentials`; 429/5xx → `server_error`; create-if-missing profile), `requestPasswordReset` (only unanswered requests fail, FR-025), `completePasswordReset` (getSession → `updateUser`; `weak_password`/`same_password` → `weak_password`; local sign-out after), `deleteAccount` (`functions.invoke('delete-account')`, sign-out only after success). `schemas.ts` sign-in/forgot/reset schemas. `useAuth.ts`: `useSignIn`, `signOut`/`signingOut`, `signOutAndClearCache`, `forgetSignedInUser`. `routeGuard.ts` `handleBackendError` (FR-008 on backend calls) wired as QueryCache/MutationCache `onError` in `src/app/_layout.tsx`. New `usePasswordReset.ts`, `useDeleteAccount.ts` (+ Zustand `useAccountDeletedNotice` → Welcome success Toast). Screens: `sign-in.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `(app)/account/index.tsx`; Welcome "Sign in with email"; `(app)/index.tsx` placeholder got an Account button (only entry point). `(auth)`/`(app)` layouts `Slot` → `Stack` (headerShown false) so back works. Edge Function `supabase/functions/delete-account/index.ts` (getUser(JWT) → `admin.deleteUser`; profile cascades — live FK confirmed `ON DELETE CASCADE`). `.eslintrc.json` ignores `/supabase/functions/*` (Deno).
- **Verification:** `npx jest` 24 suites / 151 passed / 0 failed / 4 skipped (T015). `tsc` + `eslint` clean; tests typecheck clean with scratch tsconfig. `npm run test:integration` T015 4/4 live. Live repo check (scratch Jest, real dev project, test user A): sign-in → session+existing profile, `getSession` accepts, local sign-out → null; wrong pw & unknown email both 400 `invalid_credentials`. Device (debug APK, `Nuqta_API_34`, real project, fresh Metro): Welcome 3 buttons → sign-in empty → inline errors; wrong pw → generic error; correct → `(app)` → Account shows name+email, sign-out/delete → Dialog → cancel keeps account → back works → restart keeps session → sign-out → Welcome, stays after restart; forgot-password renders, invalid email inline error, hardware back works; confirm delete with **undeployed** function → failure Toast, still signed in. Live `pg_policies` match `0002` exactly. Android bundle has no service-role key (only supabase-js `'sb_secret_'` prefix literal).
- **Left `[ ]`:** T054/T057 (real reset email never sent — needs user OK + inbox), T055/T058 (need recovery link → T059), T059/T060 (blocked by T041), T074/T075/T076/T077 (Edge Function **not deployed** — `list_edge_functions` = []; deploy needs user authorization; success path never run), T079 (real emails), T081 (RTL never forced; device LTR — needs decision), plus earlier T001–T004, T031, T034, T037, T038, T040, T041, T042.
- **Not done on purpose:** DESIGN §38/§39 Google alternative + cross links on sign-in/sign-up (not in task text). React Native Testing Library still deferred (T068/T071 checked by source-level tests + device).
- **Device note:** app prefs now `debug_http_host=localhost:8081`, `adb reverse tcp:8081 tcp:8081` → the Metro from 2026-10-18 (pid 22728) has a dead watcher and serves a stale bundle; restart it before the next device run.

**Old goal (kept for history):** Close out Phase 3 before starting any user story.

### Acceptance criteria
1. ~~T019/T020 corrections committed~~ — done, `3251f6f`.
2. App launches on an Android device/emulator and shows the Welcome screen with the Arabic title (blocked by the emulator setup above).
3. Migrations `0001`/`0002` applied to the Supabase project; T015 runs 4/4 passing, not skipped. — **partial (2026-10-15):** T015 4/4 passed (temporary Node Jest config); migration history still empty and live policies not diffed against repo SQL.
4. ~~`useAuth` handles a failed `getSession()`~~ — done 2026-10-13 (mocked tests only).
5. ~~`npm test` executes at least one test~~ — done 2026-10-13.

### Known gaps in the Phase 3 code (to fix in close-out or US1)
| File | Gap |
|---|---|
| `tests/integration/auth/rls-isolation.test.ts` (T015) | Fixed (uncommitted) and passing 4/4 on 2026-10-15. Remaining: fails under the project `jest-expo` runner (stubbed `expo/fetch`); needs the temporary Node config until an integration-test Jest setup is approved — same will hit T042/T060/T079. |
| `src/services/auth/authRepository.ts` | The backend validity check (FR-008) happens through the profile fetch; a revoked session whose JWT has not yet expired is still accepted until expiry. A session with no profile row returns `null` but stays in local storage. The 401 → refresh path is proven against mocks only, never against a real Supabase response. |
| `src/i18n/index.ts` | Sets `lng: 'ar'` but nothing forces RTL layout; `AppHeader` follows `I18nManager.isRTL` (device direction). |
| T024 | Scheme configured; Android intent filter never built/verified; redirect allow-list is a dashboard step, not done. |
| `tasks.md` | T001–T004 still `[ ]` though done; T024 is `[X]` though not verified/complete. (T015 `[X]` now backed by the 2026-10-15 run.) Not corrected (SDD edit needs approval). |

### Phase 4 (US1 — Google sign-in) — remaining
- **US1 Google sign-in VERIFIED END-TO-END (2026-10-18 17:53 local, Android debug build on `Nuqta_API_34` emulator, real project, after the user fixed the Google Cloud redirect URI + Supabase allow-list):** clean state (`pm clear`) → Welcome → button → Custom Tab → Google (remembered account, no consent prompt) → `nuqta://callback` delivered to MainActivity → `/token grant_type=pkce` 200 + `login` audit → `(app)` placeholder screen. Existing profile row untouched (`updated_at` = `created_at`, 1 row — ON CONFLICT DO NOTHING works). Force-stop + relaunch → still `(app)` (AsyncStorage session persisted, `getSession()` accepted). First-ever profile (14:41 UTC) has Google display name and DB defaults `ar`/`system`/`EGP`. The uncommitted `callback.tsx` + `useMutationState` change was in the tested bundle. Not observed: the first-time consent screen (account was remembered); RTL; physical phone. Open: server logs from the user's earlier tries (14:35, 14:37, 14:41:59 UTC) show Google callbacks with no `/token` — not reproduced on the clean run; likely Site-URL redirects before the allow-list fix or a double tap; the Android `dismiss`-vs-redirect race in expo-web-browser stays a hypothesis. T027/T028/T029 tick still needs approval to edit `tasks.md`.
- ~~**BLOCKER (2026-10-18):** Google shows `Error 400: redirect_uri_mismatch`~~ — resolved by user (Google Cloud config). Supabase sends `redirect_uri=https://<project-ref>.supabase.co/auth/v1/callback`; the Google Cloud OAuth client (Web application type) used by Supabase's Google provider must list it under Authorized redirect URIs — user action, no code fix. Verified working up to that point: Welcome renders, button → `signInWithOAuth`, S256 check passes, Custom Tab opens Supabase authorize → Google; closing the tab shows the localized `cancelled` error. Still unverified: `nuqta://callback` in Supabase Redirect URLs, the return, exchange, profile bootstrap, `(app)` navigation, and the uncommitted `callback.tsx` / `useMutationState` change.
- Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk` (built 2026-10-18, no `expo-dev-client`). Launch emulator from a persistent background shell (PowerShell `Start-Process` emulators died with the tool call). Metro: `CI=1 npx expo start --port 8081` + `adb reverse tcp:8081 tcp:8081`. Chrome first-run on the AVD: tap "Use without an account".
- ~~Unit tests broken (`Cannot find module 'expo-modules-core'`)~~ — fixed 2026-10-19 (uncommitted): one-line `package-lock.json` move of `expo-modules-core@57.0.23` to top level + `npm install --ignore-scripts`. `npx jest`: 6 suites/69 tests pass, 1 suite/4 tests skipped (T015 RLS, no test creds in env). `tsc --noEmit` and `eslint .` clean.
- **T027/T028/T029 ticked `[X]` 2026-10-19** (user-authorized). Evidence: device run above + mocked suites. Network/provider error copy proven by mocked tests only.
- **Commit prep done 2026-10-19 (not committed):** `.gitignore` gained `/android/` (Expo CNG approved — native project regenerated by `expo prebuild`/EAS; local `android/` kept) and `.mcp.json` (agent-local). `@types/react-native` removed via `npm uninstall` (lockfile −26 lines, only its entries). `jest.integration.config.js` approved as the dedicated Node runner for live Supabase tests (`npm run test:integration`); `jest-expo` stays for `npm test`. Ready set: `.gitignore`, `.wolf/{STATUS,cerebrum,memory}.md`, `package.json`, `package-lock.json`, `specs/001-authentication/tasks.md`, `src/features/auth/useAuth.ts`, `src/app/(auth)/callback.tsx`, `tests/integration/auth/rls-isolation.test.ts`, `jest.integration.config.js`.
- **US2 pass 2026-10-19 (not committed).** Ticked `[X]` (verified): T032, T033, T035, T036, T039, T043. Code: `src/features/auth/schemas.ts` (sign-up Zod schema, `PASSWORD_MIN_LENGTH = 6` = Supabase default, no `@hookform/resolvers` — local `zodFormResolver`, shared `signUpFormOptions`), `authRepository` `signUpWithPassword` (display name in `user_metadata.display_name`, `user_already_exists`/`email_exists` → pending, FR-029) / `resendConfirmationEmail` (429 → `rate_limited`) / `completeSignUpConfirmation` (reads the established session, `link_expired_or_used` if none), `useSignUp()` in `useAuth.ts`, `src/app/(auth)/sign-up.tsx` (form + inline pending state + resend + Toast), Welcome "Create account" button, `signUp.*` + `welcome.createAccount` keys (ar/en). Tests: `sign-up`, `sign-up-validation`, `sign-up-collision`, `google-links-existing-password-account` (integration, mocked), `signUpSchema` (unit). `npx jest`: 11 suites / 104 passed, 0 failed, 4 skipped (T015). typecheck + lint clean. Device (debug APK, `Nuqta_API_34`, fresh Metro with dummy Supabase env): Welcome shows the create-account button → sign-up screen renders (Arabic labels, LTR device) → mismatch shows inline `passwordMismatch` → valid submit reaches sign-up and shows the localized network error. Live project settings: email provider on, `mailer_autoconfirm: false`.
  - **Left `[ ]`:** T031 (its "confirm via deep link" step needs T041), T034 (mocked test passes, but Supabase's real linking unverified — needs a second Google account / real run), T037/T038 (never run against the real project — a real sign-up sends an email; needs user OK + a test inbox), T040 (pending state never seen on device: needs a successful real sign-up).
  - **BLOCKED:** T041 — task text requires the error category for "link opened on a device with no stored PKCE verifier" to be named in `contracts/auth-service.md` before it starts (SDD edit needs approval). Also open for T041: the contract says `completeSignUpConfirmation()` takes no input, yet with PKCE the callback must exchange `?code=` — the contract does not say which repository method does that exchange. T042 depends on T041 + real email.
  - DESIGN.md §39 also lists a Google alternative and a sign-in link on Create Account; T039 does not, so they were not added (sign-in link needs US3's screen).
- **Next existing SDD task:** decide T041 contract questions above, then T041 → T042 → T031/T040 ticks; or start US3 (T044) if US2 waits on the decision. Open first: `src/app/(auth)/callback.tsx` (uncommitted, tested on device) is the T041 route created early to absorb the Android OAuth return — note it when T041 starts. Also still open: T001–T004 unticked though done; `react-native-url-polyfill` keep/remove.
- **US1 runtime close-out (T027, T028)**: on a development build + real project verify: Welcome renders (Arabic, RTL, button, error text); S256 declared; the redirect returns; the exchange works; RLS allows the `ON CONFLICT DO NOTHING` insert; the user lands in `(app)`. Then tick T027/T028/T029 (needs approval to edit `tasks.md`).
- **Open, undecided**: on Android the `nuqta://callback` return also reaches Expo Router, which has no `callback` route until T041 — likely an unmatched-route screen during Google sign-in. Not fixed in T028 (any fix, e.g. `src/app/+native-intent.ts`, is a file outside `plan.md`).
- Quickstart Scenario 1 (US1 checkpoint) has not been run.

### Closed decisions
- ADR-021 (accepted 2026-10-13, device check pending): PKCE with S256 and a secure verifier is mandatory; `expo-crypto` supplies `getRandomValues` + `subtle.digest` in `supabaseClient.ts` only (partial adapter, not WebCrypto); fail closed, never `plain`. Install with `expo-web-browser` when T027 starts.
- T027 details (approved 2026-10-13, written into `contracts/auth-service.md` + `tasks.md`): redirect `nuqta://callback`; new `provider_error` category; display name falls back to the Google email; an existing profile row is never modified.
- ADR-019 (accepted 2026-10-13): `expo-web-browser` for the Google OAuth browser session; `expo-auth-session` not used. Install it when T027 starts.
- ADR-020 (accepted 2026-10-13): Jest + `jest-expo` is the runner. React Native Testing Library is deferred until a task needs a rendered screen (version chosen then); T025/T026 use Jest mocks; mocked tests never replace T015/T042/T060/T079; Maestro undecided.
- Deep-link scheme: custom `nuqta://` (not Universal/App Links) — see `research.md` §Deep-link scheme and redirect URLs.
- Session storage: AsyncStorage (per `research.md`), not `expo-sqlite` localStorage.
- Session-check failure UX (approved 2026-10-13): minimal localized error + manual retry, `retry: false`, no auto-retry — `spec.md` Edge Cases, `DESIGN.md` §43.
- `getSession()` contract (approved 2026-10-13): `null` = signed-out/confirmed invalid; temporary failures throw typed errors; a profile 401 alone never invalidates the session.

### Open decisions
- `react-native-url-polyfill`: installed, never imported. Keep or remove — pending user decision.
- Device-only questions (do not block mocked T025–T027; block real US1 verification):
  - Does the runtime + `expo-crypto` adapter really yield `code_challenge_method=s256`? If not, T027 is blocked (ADR-021), not relaxed.
  - On Android the OAuth return to `nuqta://callback` also reaches Expo Router, which has no `callback` route until T041 — likely an unmatched-route screen. Decide at T028 (candidate: `src/app/+native-intent.ts`, not in `plan.md`).
  - Android browser close returns `dismiss`; a successful return may race with it.
  - How the development build is produced is undecided (`android/` is not gitignored; `expo-dev-client` is not approved).
- `plan.md` still says "no new dependency beyond what was already approved" and its dependency list omits `expo-web-browser`/`expo-crypto` — not updated (needs approval).
- T041: name the error category for an email link opened on a device with no stored PKCE verifier.
- `.agents/` and `skills-lock.json` (third-party Supabase agent skills): already committed in `9831f10`; keep or remove.

---

## 📁 Active architecture

- **Stack:** Expo (SDK 57) + Expo Router + TypeScript strict, Supabase (Auth + Postgres), TanStack Query, Zustand, React Hook Form + Zod, i18next/react-i18next, AsyncStorage, Lucide icons. Jest via `jest-expo` (installed).
- **Supabase project:** `0001`/`0002` applied out of band earlier (not in migration history); `0003`/`0004` applied 2026-10-21 via MCP (recorded). Pre-existing advisor warnings: profiles `auth_rls_initplan` ×4, `rls_auto_enable()` definer, leaked-password protection off.
- **Patterns:** UI → feature hooks → repository → Supabase (Constitution Principle VIII); `(auth)`/`(app)` Expo Router groups each self-guard via `resolveRouteGuardDestination`; all user-facing copy via i18next `auth` namespace, Arabic (`ar`) default; `@/*` → `src/*` path alias (tsconfig only; resolves under both `tsc` and Metro).

---

## ⚠️ External blockers (don't block coding)

- **Supabase project:** apply `supabase/migrations/0001_*` and `0002_*`; status unknown.
- **RLS isolation test (T015) needs 2 test accounts:** `SUPABASE_TEST_USER_A_EMAIL/PASSWORD`, `SUPABASE_TEST_USER_B_EMAIL/PASSWORD` (already-confirmed email/password accounts) — see `.env.example`. Test self-skips if unset.
- **Deep-link redirect allow-list:** add `nuqta://callback` to Supabase Auth → URL Configuration → Redirect URLs (dashboard action) before T042/T060 — and before Google sign-in (T027/T028) can be verified on a device.
- **Google OAuth provider:** must be configured in the Supabase project before US1; status unknown.

---

## 🔧 Useful commands

```bash
npm run typecheck   # tsc --noEmit (src only)
npm run lint        # eslint .
npm test            # jest (tests/**/*.test.{ts,tsx})
npx expo-doctor
npm run android     # expo start --android (needs device/emulator)
```

---

## 📚 References (read IF needed)

- `.wolf/cerebrum.md` — User Preferences + Do-Not-Repeat + Decision Log
- `.wolf/anatomy.md` — token-efficient file index
- `.wolf/buglog.json` — known bugs + fixes
