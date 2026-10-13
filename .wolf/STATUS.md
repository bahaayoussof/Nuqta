# STATUS — nuqta

> Single source of truth for resuming work. Read this FIRST when starting a session.
> Update this file at the end of every work phase so the next `/clear` resumes in 1 read.
> Last updated: 2026-10-13

---

## ✅ Done

Each entry says how far it is proven: **committed**, **implemented** (code exists), or **verified** (a check actually ran and passed).

- **001-authentication Phase 1 (Setup, T001–T004)** — implemented and verified by tooling: Expo SDK 57 + TS strict, eslint/prettier, approved stack installed, `.env.example` + local `.env` use `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. `tasks.md` checkboxes for T001–T004 are still `[ ]` (stale, not corrected).
- **001-authentication Phase 2 (Design-System Foundation, T005–T012)** — committed in `d8596ff`: tokens, Button, TextInput, Dialog, AppHeader, Toast. Implemented only: no tests, not compared against `files/design/DESIGN.md` since, and no production screen imports the five components yet (only `tokens`).
- **001-authentication Phase 3 (Foundational, T013–T024)** — **committed** in `9831f10` (local only, not pushed): `profiles` migration + RLS policies, `Profile`/`Session` types, i18n auth namespace + i18next init, Supabase client (AsyncStorage-backed), `authRepository.getSession()`/`signOut()`, `useAuth`, `routeGuard`, `(auth)`/`(app)` layouts wired to the guard, static Welcome shell, `nuqta://` scheme in `app.json` (documented in `research.md`).
- **Stabilization pass 2026-10-12** — reverted an accidental typo in `.specify/memory/constitution.md`; removed unused `expo-sqlite` (dependency + `app.json` plugin; it was outside the approved stack and nothing imported it).

- **T019/T020 corrections 2026-10-13** — implemented and verified by mocked tests, **not committed** (awaiting approval): `signOut` is `scope: 'local'` (FR-009); `getSession()` returns `null` only for signed-out/invalid and throws a typed `AuthRepositoryError` (`network` / `server_error`) otherwise; `useAuth` reads one shared TanStack Query entry (`['auth','session']`), so both layout guards and screens agree; the guard has an `error` destination with a localized retry state; `QueryClientProvider` mounted in `src/app/_layout.tsx`. Tests: `tests/unit/auth/authSession.test.ts`.
- **T019/T020 SDD alignment 2026-10-13 (second pass)** — implemented and verified by mocked tests, **not committed** (awaiting approval). User-approved decisions, now written into the SDD docs: `contracts/auth-service.md` `getSession()` (null = signed-out/confirmed invalid; `network`/`server_error` thrown; a profile-request 401 alone is not invalid), `spec.md` Edge Cases (session check that cannot complete → localized error + manual retry, no auto-retry), `research.md` §Auth route guards, `plan.md` (new file + `session.*` keys), `DESIGN.md` §43 "Session check", `tasks.md` T019/T020/T022 wording. Code: on a profile 401 `getSession()` calls `supabase.auth.refreshSession()` once and repeats the request — `null` + local sign-out only if the auth server rejects the refresh; auth-server 5xx (incl. retryable 502/503/504) is `server_error`, status 0 is `network`; loading + error/retry UI lives once in `src/features/auth/SessionCheckView.tsx`; `session.checkFailed` copy no longer blames the internet connection (it also covers `server_error`).

### Verification state (2026-10-13)

| Check | Result |
|---|---|
| `npm run typecheck` | Passed (exit 0). `tsconfig.json` includes only `src`, so `tests/` is not typechecked by this script; `tests/unit` was typechecked once with a scratch tsconfig (exit 0). |
| `npm run lint` | Passed (exit 0). |
| `npm test` (Jest) | 31 executed, 31 passed, 0 failed, 4 skipped (the T015 RLS suite). All 31 are mocked; none touch Supabase. No test renders a component (`SessionCheckView`, the layouts and `useAuth()` itself are unrendered — no component-testing library installed). |
| `npx expo-doctor` | 20/21 (run 2026-10-12). Patch mismatches: `expo`, `expo-constants`, `expo-linking`, `expo-router`. |
| Android JS bundle | `expo export --platform android` succeeds (bundling only, dummy env values). |
| App launched on device/emulator | **Not done.** Emulator will not start: `ANDROID_SDK_HOME=C:\Android` hides the AVD, and `Medium_Phone_API_35` points at an API 35 system image that is not installed (only API 34 is). Boot, routing, the new error/retry state, Arabic/RTL rendering and session behaviour are unverified. |
| Supabase migrations applied | **Not confirmed.** Nothing in this repo has connected to the Supabase project. |
| RLS isolation (T015) | Test written, never executed (self-skips without test accounts). |

---

## 🚀 Next phase

**Goal:** Close out Phase 3 before starting any user story. No authentication user story (US1–US7, T025–T082) is implemented yet.

### Acceptance criteria
1. T019/T020 corrections committed (needs explicit user approval for the commit).
2. App launches on an Android device/emulator and shows the Welcome screen with the Arabic title (blocked by the emulator setup above).
3. Migrations `0001`/`0002` applied to the Supabase project; T015 runs 4/4 passing, not skipped.
4. ~~`useAuth` handles a failed `getSession()`~~ — done 2026-10-13 (mocked tests only).
5. ~~`npm test` executes at least one test~~ — done 2026-10-13.

### Known gaps in the Phase 3 code (to fix in close-out or US1)
| File | Gap |
|---|---|
| `tests/integration/auth/rls-isolation.test.ts` (T015) | Never executed. Case (d) inserts an `id` that already exists, so it fails on the primary key even with RLS off — it cannot detect a broken insert policy. `upsert` results in `beforeAll` are unchecked. |
| `src/services/auth/authRepository.ts` | The backend validity check (FR-008) happens through the profile fetch; a revoked session whose JWT has not yet expired is still accepted until expiry. A session with no profile row returns `null` but stays in local storage. The 401 → refresh path is proven against mocks only, never against a real Supabase response. |
| `src/i18n/index.ts` | Sets `lng: 'ar'` but nothing forces RTL layout; `AppHeader` follows `I18nManager.isRTL` (device direction). |
| T024 | Scheme configured; Android intent filter never built/verified; redirect allow-list is a dashboard step, not done. |
| `tasks.md` | T001–T004 still `[ ]` though done; T015 and T024 are `[X]` though not verified/complete. Not corrected (SDD edit needs approval). |

### Then: Phase 4 (US1 — Google sign-in, T025–T030)
- `signInWithGoogle()` in `authRepository.ts`, profile bootstrap create-if-missing (DB defaults; do not re-specify `locale`/`theme`/`currency`).
- Google button in `welcome.tsx`; cancel/network/provider errors via i18next copy.
- Tests T025/T026/T030.

### Closed decisions
- Deep-link scheme: custom `nuqta://` (not Universal/App Links) — see `research.md` §Deep-link scheme and redirect URLs.
- Session storage: AsyncStorage (per `research.md`), not `expo-sqlite` localStorage.
- Session-check failure UX (approved 2026-10-13): minimal localized error + manual retry, `retry: false`, no auto-retry — `spec.md` Edge Cases, `DESIGN.md` §43.
- `getSession()` contract (approved 2026-10-13): `null` = signed-out/confirmed invalid; temporary failures throw typed errors; a profile 401 alone never invalidates the session.

### Open decisions
- `react-native-url-polyfill`: installed, never imported. Keep or remove — pending user decision.
- Test tooling: Jest (`jest-expo`) is installed and configured, but `specs/testing-strategy.md` still says the runner is undecided and there is no ADR. `@testing-library/react-native` is **not** in `package.json`; component tests (T025 onward) need it.
- `expo-web-browser` (required by `research.md` for Google OAuth) is not installed and not in the approved stack — needs an ADR before T027.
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
- **Deep-link redirect allow-list:** add `nuqta://callback` to Supabase Auth → URL Configuration → Redirect URLs (dashboard action) before T042/T060.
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
