# Cerebrum

> OpenWolf's learning memory. Updated automatically as the AI learns from interactions.
> Do not edit manually unless correcting an error.
> Last updated: 2026-09-15

## User Preferences

<!-- How the user likes things done. Code style, tools, patterns, communication. -->

## Key Learnings

- **Project:** nuqta
- This session's sandbox denies ALL `Bash`/`PowerShell` invocations of `npm`, `npx`, `tsc`, or the `.specify/scripts/powershell/check-prerequisites.ps1` script — "no approval surface" error, not a transient failure. Trivial commands (`echo`, `ls`, `mkdir`, `rm`) still work. Do not retry blocked commands; fall back to manual file reads (Glob/Read) to reconstruct feature-dir/prereq state, and do a manual code self-review instead of running the compiler/test suite.
- Expo SDK ≥49 resolves tsconfig `paths` (`@/*` → `src/*`) via its default Metro config with no `metro.config.js` needed — but this project has never actually run a build, so treat it as unverified, not confirmed, until someone runs `expo start` or `tsc --noEmit` outside this sandbox.

## Do-Not-Repeat

<!-- Mistakes made and corrected. Each entry prevents the same mistake recurring. -->
<!-- Format: [YYYY-MM-DD] Description of what went wrong and what to do instead. -->

- [2026-09-16] `tasks.md` had Phase 1 (Setup) tasks unchecked while Phase 1's actual files already existed in the repo (Phase 2 was checked). Don't assume an unchecked task means undone work — verify against real repo state (Glob/Read) before treating a task as pending or re-doing it.
- [2026-09-16] `.local/watch-handoff.ps1` dot-sources `handoff-common.ps1`/`claude-executor.ps1`/`verify-checks.ps1` once at startup — editing those files on disk does NOT affect an already-running watcher process. Confirmed via log: Phase 3 verification pipeline was added to disk at 14:05 but never fired for 3 comments the live watcher (started 13:42:41) processed afterward. Any fix to `.local/*.ps1` requires the user to stop+restart the watcher (`.local/stop-handoff-watcher.ps1` then `.local/start-handoff-watcher.ps1`) before it takes effect — this sandboxed session cannot do that restart itself (no shell approval surface, see buglog bug-001/002/003).
- [2026-09-16] `--permission-prompts none` alone does not guarantee Bash is denied for the `claude -p` handoff subprocess — it only auto-denies calls that would need a prompt. Must pass `--disallowed-tools Bash` explicitly to structurally prevent the sandboxed Claude session from self-verifying (running npm/tsc/eslint itself) instead of deferring to the host-side `Invoke-Phase3VerificationCycle`.

## Decision Log

<!-- Significant technical decisions with rationale. Why X was chosen over Y. -->

- [2026-09-16] Chose `jest-expo` + `@testing-library/react-native` as the test runner for 001-authentication (testing-strategy.md left this open). Declared in `package.json` but not installed this session (npm install blocked by sandbox) — next session must run `npm install` before tests are runnable.
- [2026-09-16] Deep-link scheme for 001-authentication: custom `nuqta://` scheme (not Universal/App Links) — simplest for MVP, no domain/assetlinks.json hosting, Expo auto-generates the Android intent-filter. Documented in `specs/001-authentication/research.md`.

## Session notes 2026-10-12

- Key Learning: Supabase's official Expo quickstart installs `expo-sqlite` (for a localStorage session store) and `react-native-url-polyfill`. This project uses AsyncStorage per `research.md`, so `expo-sqlite` was removed as unused. Don't re-add it from the quickstart.
- Key Learning: Expo SDK 57 ships built-in `URL`/`URLSearchParams` on native (`expo/src/winter`), replacing React Native's shims.
- Key Learning: `expo start --port <n>` plus a request for `node_modules/expo-router/entry.bundle?platform=android` verifies Metro bundling without a device and without running app code. The bundle inlines `EXPO_PUBLIC_*` values, so never keep or print it.
- User Preference: user stages files themselves and approves each step separately (dependency removal, STATUS update, commit). Report evidence first, then wait.

## Session notes 2026-10-13

- Key Learning: `supabase.auth.signOut()` defaults to `scope: 'global'` (all devices). This app must always pass `{ scope: 'local' }` (FR-009).
- Key Learning: postgrest-js reports a request that never reached the backend as `status: 0` with an `error` object; it does not throw. `supabase.auth.getSession()` returns an `AuthRetryableFetchError` (check with `isAuthRetryableFetchError`) when an expired session cannot be refreshed offline.
- Key Learning: `jest-expo` maps the tsconfig `@/*` alias to `<rootDir>/src` automatically; tests can import `@/…` and `jest.mock('@/…')` with no `moduleNameMapper`.
- Key Learning: hook logic can be tested without a renderer by exporting the `queryOptions` and a pure selector, then driving `QueryObserver` from `@tanstack/react-query`. Create each observer and subscribe before creating the next (an observer created before the fetch starts keeps a stale result until the next update), and use `gcTime: Infinity` or Jest will not exit.
- Decision: auth session state lives in one TanStack Query entry (`['auth','session']`), not per-hook `useState` and not Zustand — it is remote state (Constitution VIII). `QueryClientProvider` is mounted in `src/app/_layout.tsx`.
- Decision: `getSession()` returns `null` only for signed-out/invalid; `network`/`server_error` throw `AuthRepositoryError` and the guard shows a retry state instead of redirecting to Welcome.
- Do-Not-Repeat: [2026-10-13] `.wolf/STATUS.md` said Phase 3 was uncommitted after it had been committed (`9831f10`). Check `git log` before trusting STATUS on commit state.
- Do-Not-Repeat: [2026-10-13] A Jest run that exits 0 with every test skipped is not a pass; report executed/passed/failed/skipped separately.

## Session notes 2026-10-13 (SDD alignment)

- Decision (user-approved): a profile-request HTTP 401 alone never invalidates a stored session. `getSession()` refreshes once (`supabase.auth.refreshSession()`) and repeats the request; only the auth server rejecting the refresh returns `null` + local sign-out. Written into `contracts/auth-service.md`.
- Decision (user-approved): session-check failure shows a minimal localized error + manual retry; `retry: false` stays; no component-testing library for now.
- Key Learning: auth-js wraps 502/503/504 as `AuthRetryableFetchError` with the real status, and uses status 0 only for "no response". Classify status 0 as `network`, any 5xx as `server_error`.
- Key Learning: TanStack Query structurally shares replaced query data, so a refetched object is `toEqual`, not `toBe`, the mocked value.
- Key Learning: `tests/` is outside `tsconfig.json`; a scratch tsconfig extending it (absolute `include`, `types: ["jest"]`) typechecks tests without touching the repo.
- Key Learning: multi-line Bash heredocs containing apostrophes fail in this Git Bash tool ("unexpected EOF"); write the script with the Write tool into the scratchpad and run it.
- User Preference: review first (read-only), then a separate change pass after the user approves each decision; SDD docs are edited only for approved decisions.
