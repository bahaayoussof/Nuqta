# STATUS — nuqta

> Single source of truth for resuming work. Read this FIRST when starting a session.
> Update this file at the end of every work phase so the next `/clear` resumes in 1 read.
> Last updated: 2026-10-18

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
| Supabase migrations applied | **Schema live, history not tracked** (checked 2026-10-15 via Supabase MCP, dev project `niekogblyvzkoeoemdpb`): `public.profiles` exists, RLS enabled (not forced), 4 policies `profiles_{select,insert,update,delete}_own`. `list_migrations` returns `[]` — `0001`/`0002` not recorded as applied; live policies not diffed against the repo SQL. |
| RLS isolation (T015) | **Verified 2026-10-15: 4 passed, 0 failed, 0 skipped** against dev project `niekogblyvzkoeoemdpb`, publishable key only (secret key unset). (a) own read ok; (b) cross read → `null`, no error; (c) cross update → 0 rows, B unchanged; (d) foreign-id insert → `42501`. DB after: 2 profiles (A, B), 0 tampered rows. The test-file fix (42501 check, checked bootstrap) is **uncommitted**. **Runs only with a temporary out-of-repo config** — under the project `jest-expo` preset it fails in setup (`"undefined" is not valid JSON`: jest-expo installs `expo/fetch` with a stubbed native module). Temporary config: `{"rootDir":"<repo>","testEnvironment":"node","testMatch":["<rootDir>/tests/integration/auth/rls-isolation.test.ts"],"transform":{"\\.[jt]sx?$":"babel-jest"},"transformIgnorePatterns":["/node_modules/(?!expo/virtual/)"]}`; env loaded shell-only: `set -a; . ./.env.test.local; set +a; npx jest --config <file> --forceExit` (`--forceExit`: open handles, likely supabase-js refresh timers). Test users: dedicated, email-confirmed, created via Auth Admin API; credentials only in Git-ignored `.env.test.local`; admin key only in Git-ignored `.env.admin.local`. |

---

## 🚀 Next phase

**Goal:** Close out Phase 3 before starting any user story. No authentication user story (US1–US7, T025–T082) is implemented yet.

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
- ~~**BLOCKER (2026-10-18):** Google shows `Error 400: redirect_uri_mismatch`~~ — resolved by user (Google Cloud config). Supabase sends `redirect_uri=https://niekogblyvzkoeoemdpb.supabase.co/auth/v1/callback`; the Google Cloud OAuth client (Web application type) used by Supabase's Google provider must list it under Authorized redirect URIs — user action, no code fix. Verified working up to that point: Welcome renders, button → `signInWithOAuth`, S256 check passes, Custom Tab opens Supabase authorize → Google; closing the tab shows the localized `cancelled` error. Still unverified: `nuqta://callback` in Supabase Redirect URLs, the return, exchange, profile bootstrap, `(app)` navigation, and the uncommitted `callback.tsx` / `useMutationState` change.
- Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk` (built 2026-10-18, no `expo-dev-client`). Launch emulator from a persistent background shell (PowerShell `Start-Process` emulators died with the tool call). Metro: `CI=1 npx expo start --port 8081` + `adb reverse tcp:8081 tcp:8081`. Chrome first-run on the AVD: tap "Use without an account".
- ~~Unit tests broken (`Cannot find module 'expo-modules-core'`)~~ — fixed 2026-10-19 (uncommitted): one-line `package-lock.json` move of `expo-modules-core@57.0.23` to top level + `npm install --ignore-scripts`. `npx jest`: 6 suites/69 tests pass, 1 suite/4 tests skipped (T015 RLS, no test creds in env). `tsc --noEmit` and `eslint .` clean.
- **T027/T028/T029 ticked `[X]` 2026-10-19** (user-authorized). Evidence: device run above + mocked suites. Network/provider error copy proven by mocked tests only.
- **Commit prep done 2026-10-19 (not committed):** `.gitignore` gained `/android/` (Expo CNG approved — native project regenerated by `expo prebuild`/EAS; local `android/` kept) and `.mcp.json` (agent-local). `@types/react-native` removed via `npm uninstall` (lockfile −26 lines, only its entries). `jest.integration.config.js` approved as the dedicated Node runner for live Supabase tests (`npm run test:integration`); `jest-expo` stays for `npm test`. Ready set: `.gitignore`, `.wolf/{STATUS,cerebrum,memory}.md`, `package.json`, `package-lock.json`, `specs/001-authentication/tasks.md`, `src/features/auth/useAuth.ts`, `src/app/(auth)/callback.tsx`, `tests/integration/auth/rls-isolation.test.ts`, `jest.integration.config.js`.
- **Next existing SDD task:** Phase 5 / US2 — T031 (sign-up integration test). Not started. Open first: `src/app/(auth)/callback.tsx` (uncommitted, tested on device) is the T041 route created early to absorb the Android OAuth return — note it when T041 starts. Also still open: T001–T004 unticked though done; `react-native-url-polyfill` keep/remove.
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
- **Key tables / modules:** `profiles` (Supabase Postgres, RLS-scoped to `id = auth.uid()`); `src/services/auth/authRepository.ts` is the only Supabase-touching module; `src/features/auth/{useAuth,routeGuard}.ts` (session state = TanStack Query entry `['auth','session']`) and `SessionCheckView.tsx` (shared loading/error+retry view); `src/design-system/*` (tokens, Button, TextInput, Dialog, AppHeader, Toast).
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
