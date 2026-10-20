# Cerebrum

> OpenWolf's learning memory. Updated automatically as the AI learns from interactions.
> Do not edit manually unless correcting an error.
> Last updated: 2026-09-15

## User Preferences

<!-- How the user likes things done. Code style, tools, patterns, communication. -->

## Key Learnings
- [2026-10-20] Claude Code permission rules evaluate deny → ask → allow; a broad `ask` (e.g. `Bash(adb install *)`) beats any narrower `allow`. To auto-allow a safe subset, remove/narrow the broad ask, then add the specific allow. Live-Supabase `npm run test:integration`, Git writes, `supabase` CLI, execute_sql/apply_migration stay in ask on purpose.
- Live scratch Jest on Windows (jest.live.config.js with roots in the scratchpad): `testMatch`/`testRegex` find 0 files for the scratch path; run with `--runTestsByPath "$(cygpath -w <file>)" --testTimeout 60000` (real network exceeds the 5 s default).

- **Project:** nuqta
- This session's sandbox denies ALL `Bash`/`PowerShell` invocations of `npm`, `npx`, `tsc`, or the `.specify/scripts/powershell/check-prerequisites.ps1` script — "no approval surface" error, not a transient failure. Trivial commands (`echo`, `ls`, `mkdir`, `rm`) still work. Do not retry blocked commands; fall back to manual file reads (Glob/Read) to reconstruct feature-dir/prereq state, and do a manual code self-review instead of running the compiler/test suite.
- Expo SDK ≥49 resolves tsconfig `paths` (`@/*` → `src/*`) via its default Metro config with no `metro.config.js` needed — but this project has never actually run a build, so treat it as unverified, not confirmed, until someone runs `expo start` or `tsc --noEmit` outside this sandbox.
- Google OAuth via Supabase: Google sees `redirect_uri=https://<ref>.supabase.co/auth/v1/callback`, never `nuqta://callback`. `redirect_uri_mismatch` = Google Cloud OAuth client config, not app code. `nuqta://callback` belongs in Supabase → Auth → URL Configuration → Redirect URLs. GoTrue's OAuth `state` is now an opaque UUID — the allow-list cannot be checked by decoding it; only a real round-trip proves it.
- The signed-in landing `(app)/index.tsx` is a placeholder: a white screen with Latin "nuqta" in the middle. The user took it for a failure; it means sign-in succeeded. The Welcome screen shows the Arabic "نقطة" plus the Google button.
- Proving a Google sign-in on the server without exposing tokens: in auth_logs, look for `/callback` 302 → `/token grant_type=pkce` 200 → audit `login`. A `/callback` 302 with no `/token` after it means the app never exchanged that code. Edge logs keep full callback URLs including Google `code` values, so never paste them.
- An in-place `expo` patch bump can make npm nest `expo-modules-core` under `node_modules/expo/node_modules`, which breaks the jest-expo preset (`Cannot find module 'expo-modules-core'`). The smallest fix is to move that one lockfile key to `node_modules/expo-modules-core` and run `npm install`. Plain `npm dedupe` also changes unrelated packages, so avoid it.
- Supabase public `GET /auth/v1/settings` (anon key) shows which providers are enabled — safe read-only check.
- RTL (2026-10-19): layout direction follows the **app language** via `direction: i18n.dir()` on the root View in `src/app/_layout.tsx` — not `I18nManager` (device). A `Modal` is its own native root and does NOT inherit it: any Modal-based component must set `direction: i18n.dir()` itself (Dialog does). Directional icons pick from `i18n.dir()`, never `I18nManager.isRTL`. Screens use no left/right; they inherit. Android quirks seen on device: Latin values (email) inside RTL fields stay LTR-aligned (firstStrong) and password dots are always LTR (platform) — both correct.
- Device verification gotcha: `CI=1 npx expo start` disables Metro reloads/watch — edits never reach the device. Use watch mode (`npx expo start --port 8081 < /dev/null` in a background task) when iterating on UI.
- To preview English, temporarily set `lng: 'en'` in `src/i18n/index.ts` (no language switcher in this feature) and revert.
- Permissions live ONLY in `.claude/settings.local.json` (whole `.claude/` is gitignored; project `settings.json` holds OpenWolf hooks only). `ask` beats `allow`; git writes, deps, gradle/prebuild, supabase CLI + mutating MCP, adb input/install/rm/pm clear, rm/mv/Remove-Item stay in `ask`. Add new allows as generic wildcard rules there, never per-session one-offs.

## Do-Not-Repeat
- [2026-10-20] Only ONE `/recover` (or sign-up/resend) per email link test. A later request for the same user — even one that 429s — creates a newer `auth.flow_state`; GoTrue `/verify` binds the code to the user's LATEST flow, and auth-js deletes that flow's verifier on the 429 → earlier email's link fails locally (`AuthPKCECodeVerifierMissingError`, no `/token` in logs). Diagnose: `auth.flow_state` (`created_at`, `auth_code_issued_at`) + auth_logs. Built-in SMTP limit observed = 2 emails/h per project. Recovery flow exchanged fine 2.5 min after creation (12:13→12:15:31); a 46-min-old flow failed `flow_state_expired`.
- [2026-10-20] Reading app AsyncStorage on the debug APK: `adb exec-out run-as com.nuqta.app cat databases/RKStorage > <scratch>/rk.db` then `python -I` sqlite3 on table `catalystLocalStorage` (no sqlite3 binary on the AVD). Holds session tokens — print keys/lengths only.
- [2026-10-20] Permission prompts on "safe" commands came from: `cd …;`/`&&`-chained Bash (every segment must match a rule), args/redirects not covered by exact rules (`Bash(npm test)` ≠ `npm test -- x`), and scripts run from per-session scratchpad paths (UUID changes each session → rule never reused). Run one plain command per call, no `cd` prefix, no scratchpad wrapper scripts for adb/UI driving.
- [2026-10-20] UI hierarchy inspection without prompts = 3 separate already-allowed calls, never a piped `uiautomator dump | Select-String | ForEach-Object` one-liner: (1) PowerShell `adb shell uiautomator dump /sdcard/ui.xml`, (2) PowerShell `adb pull /sdcard/ui.xml <scratchpad>\ui.xml`, (3) Grep tool on that file (e.g. `text="[^"]+"`, `-o`). Use the PowerShell tool, not Git Bash, for device paths: Git Bash rewrites `/sdcard/...` to `C:/Program Files/Git/sdcard/...` (dump lands at `/Files/Git/sdcard`), and an `MSYS_NO_PATHCONV=1` prefix would break rule matching. No new permission rules were needed.
- [2026-10-20] Google sign-in Custom Tab on the emulator silently reuses the one Google account signed into Chrome (`baha2youssof@gmail.com`) — no chooser; the app does not send `prompt=select_account`. Since T034 (2026-10-20) that address is user `59e82be9` (email+google identities, password in session scratch only); old Google-only user `a376ecab` was deleted. `baha2youssef@gmail.com` (e) is the separate email/password user `bc39919a`.
- [2026-10-20] Real email links (sign-up/recovery) only work when opened ON the emulator that started the flow (PKCE verifier in app AsyncStorage). A click on the PC browser consumes the one-time token (`/verify` 303, email confirmed) with no `/token` exchange → account confirmed, no session/profile, link dead. Tell the user to copy the link (not click) into a scratch file and fire it with `adb shell am start -d "$(cat file)"`. Diagnose via auth_logs: `/verify` vs `/token` events.

<!-- Mistakes made and corrected. Each entry prevents the same mistake recurring. -->
<!-- Format: [YYYY-MM-DD] Description of what went wrong and what to do instead. -->

- [2026-09-16] `tasks.md` had Phase 1 (Setup) tasks unchecked while Phase 1's actual files already existed in the repo (Phase 2 was checked). Don't assume an unchecked task means undone work — verify against real repo state (Glob/Read) before treating a task as pending or re-doing it.
- [2026-09-16] `.local/watch-handoff.ps1` dot-sources `handoff-common.ps1`/`claude-executor.ps1`/`verify-checks.ps1` once at startup — editing those files on disk does NOT affect an already-running watcher process. Confirmed via log: Phase 3 verification pipeline was added to disk at 14:05 but never fired for 3 comments the live watcher (started 13:42:41) processed afterward. Any fix to `.local/*.ps1` requires the user to stop+restart the watcher (`.local/stop-handoff-watcher.ps1` then `.local/start-handoff-watcher.ps1`) before it takes effect — this sandboxed session cannot do that restart itself (no shell approval surface, see buglog bug-001/002/003).
- [2026-09-16] `--permission-prompts none` alone does not guarantee Bash is denied for the `claude -p` handoff subprocess — it only auto-denies calls that would need a prompt. Must pass `--disallowed-tools Bash` explicitly to structurally prevent the sandboxed Claude session from self-verifying (running npm/tsc/eslint itself) instead of deferring to the host-side `Invoke-Phase3VerificationCycle`.

## Decision Log

- 2026-10-19 (user-approved): **Expo CNG.** `/android/` is gitignored and regenerated by `expo prebuild` / `expo run:android` / EAS. Never hand-edit it; native config belongs in `app.json` and config plugins. `.mcp.json` stays local (gitignored). Live Supabase integration tests run on `jest.integration.config.js` (Node env) via `npm run test:integration`; unit and mocked tests stay on `jest-expo` (`npm test`).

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

## Session notes 2026-10-13 (Phase 4 dependency decisions)

- Decision (user-approved, ADR-019): `expo-web-browser` is the OAuth browser tool for Google sign-in; `expo-auth-session` is not used. Imported only by `authRepository.ts`. Install at T027, not before.
- Decision (user-approved, ADR-020): Jest + `jest-expo` is the test runner. React Native Testing Library is deferred until a task needs a rendered screen; its version is chosen at install. T025/T026 use existing Jest mocks. Mocked tests never replace real-backend tasks (T015, T042, T060, T079). Maestro undecided.
- Key Learning: auth-js defaults to `flowType: 'implicit'`; PKCE must be set in the client options and is client-wide (it also changes the email confirmation/recovery links to `?code=`). Without WebCrypto, auth-js falls back to the `plain` PKCE challenge with a console warning. `exchangeCodeForSession` returns `redirectType` (`recovery` or null).
- Key Learning: the custom `nuqta://` scheme is not registered inside Expo Go, so an OAuth or email redirect to `nuqta://callback` cannot return to the app there; a development build is needed to verify it.
- User Preference: new dependencies are proposed as ADRs with Status Proposed first, accepted in a separate pass, and installed only when the task that needs them starts.

## Session notes 2026-10-13 (ADR-021, PKCE S256)

- Decision (user-approved, ADR-021): PKCE with S256 and a secure verifier is mandatory for Supabase Auth; never fall back to `plain`. `expo-crypto` supplies `crypto.getRandomValues` + `crypto.subtle.digest` in `supabaseClient.ts` only; fail closed at client creation and before opening the OAuth browser. Device verification still pending.
- Key Learning: auth-js cannot be told to force S256. With no global `crypto` it builds the PKCE verifier from `Math.random()` and sends `plain`; a polyfill must provide BOTH `getRandomValues` and `subtle.digest` (defining `crypto` with only `subtle` makes auth-js call a missing `getRandomValues`).
- Key Learning: `signInWithOAuth` with `skipBrowserRedirect` builds its URL locally with no network call, so the declared `code_challenge_method` can be asserted in a unit test and checked before the browser opens.
- Do-Not-Repeat: [2026-10-13] The `expo-crypto` adapter is partial (`digest` only on `subtle`). Do not call `supabase.auth.getClaims()` or any other `crypto.subtle` API without extending it under a new decision.
- Decision (user-approved): new `provider_error` category; Google display name falls back to the Google email; `signInWithGoogle()` never modifies an existing profile row.
- User Preference: a security requirement is never weakened to fit tooling; report the blocker instead.

## Session notes 2026-10-13 (T027 implementation)

- Key Learning: `await import()` is not transformed in this Jest setup. To re-load a module with different mocks: `jest.resetModules()` + `jest.doMock()` + `jest.requireActual()` (nested dependencies still get their mocks).
- Key Learning: `@react-native-async-storage/async-storage/jest/async-storage-mock` is a working in-memory store and a CommonJS module (no `default`); the real supabase client runs on it in Jest.
- Key Learning: the real auth-js client can be exercised offline in Jest (`signInWithOAuth` + `skipBrowserRedirect` makes no request). Jest's global `crypto` can be removed with `Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true })` to simulate the native runtime.
- Key Learning: `npx expo install <pkg>` also adds the package's config plugin to `app.json` (it added `expo-web-browser`). Check the `app.json` diff after installing.
- Key Learning: `upsert(row, { onConflict: 'id', ignoreDuplicates: true })` is the create-if-missing profile bootstrap (never updates an existing row). Not yet run against real RLS.
- Do-Not-Repeat: [2026-10-13] Test fixtures for auth errors must be real `AuthApiError` / `AuthRetryableFetchError` instances; plain objects fail `isAuthRetryableFetchError` and get misclassified.
- User Preference: a task whose real-device/real-backend behaviour has not run stays unchecked in `tasks.md`, even when its mocked tests pass (my reading of "do not mark tasks complete without verification").

## Session notes 2026-10-13 (T028/T029)

- Decision: the Google sign-in action lives in `useAuth()` as a TanStack mutation; `onSuccess` is in the mutation options (not per-call) and writes the result into `['auth','session']`, so it still runs if Welcome is unmounted and no second session check is made.
- Key Learning: a mutation can be tested without a renderer with `MutationObserver(client, options).mutate()`; give the test QueryClient `mutations: { gcTime: Infinity }` too.
- Key Learning: the `expo-web-browser` config plugin is a no-op unless given `experimentalLauncherActivity`.
- User Preference: SDD documents (including `tasks.md` checkboxes) are not edited without explicit approval; report completion and let the user approve the tick.

## Session notes 2026-10-19 (US2)

- User Preference: "mark it complete only when verified" — ticks allowed for tasks verified this session; tasks whose real-backend/device behaviour has not run (T037/T038/T040) stay `[ ]`, same rule as T027.
- Key Learning: `@hookform/resolvers` is not installed (not in approved stack). `src/features/auth/schemas.ts` has a local `zodFormResolver`; reuse it for sign-in/forgot/reset forms.
- Key Learning: RHF 7.88 `createFormControl(options)` + `setValue` + `await handleSubmit(fn)()` + `getFieldState(name).error` tests the real submit pipeline with no renderer.
- Key Learning: Expo Router dev bundles split routes lazily — grepping `entry.bundle` for route code finds nothing; that is not a stale bundle.
- Key Learning: emulator debug build fetches JS from `10.0.2.2:8081` (host directly), so `adb reverse` to another port is ignored. To use another Metro: `run-as com.nuqta.app` write `shared_prefs/com.nuqta.app_preferences.xml` with `debug_http_host=localhost:8081`, then `adb reverse tcp:8081 tcp:<port>`. Git Bash needs `MSYS_NO_PATHCONV=1` for `adb push ... /data/...`. Metro processes left from earlier days may have dead watchers.
- Key Learning: live project `GET /auth/v1/settings`: email provider on, `mailer_autoconfirm: false` (confirmation required). Password min length is not exposed there; app uses Supabase default 6.
- Do-Not-Repeat: [2026-10-19] Don't feed a heredoc to `python -` in this Git Bash — it hangs (Store python stub). Use `node -e`; `return` is illegal at top level of `node -e`.

## Session notes 2026-10-19 (US3–US7)

- Key Learning: auth-js `signOut({scope:'local'})` removes the stored session even when the server call fails (non-401/403/404 errors still call `_removeSession`), so the app can treat sign-out as done regardless of the result.
- Key Learning: Supabase `signInWithPassword` answers 400 `invalid_credentials` for both unknown email and wrong password (verified live 2026-10-19); `email_not_confirmed` is also 400 and must be mapped to the same generic error.
- Key Learning: expo-router typed routes list `(app)/account/index.tsx` only as `/account/index`; `router.push('/(app)/account' as Href)` is needed. The generator also scans tests/ and supabase/ (odd, harmless).
- Key Learning: expo-router SDK 57 ships its own `Stack` (no `@react-navigation/native-stack` in node_modules); `Slot`-only layouts have no back history, so `router.back()`/hardware back fails — group layouts now use `<Stack screenOptions={{ headerShown: false }} />`.
- Key Learning: `adb shell input text` stops at `@`; type the local part, `input keyevent KEYCODE_AT`, then the domain. Git Bash needs `MSYS_NO_PATHCONV=1` for `/sdcard/...` paths. UI helper: scratchpad `ui.sh` (dump/tap/text/wait via uiautomator).
- Key Learning: a Metro left running from a previous day can keep regenerating `.expo/types/router.d.ts` while serving a stale bundle — new screens missing on device = restart Metro (or run a fresh one on 8082 + `adb reverse tcp:8081 tcp:8082`). `TaskStop` on a background `npx expo start` does not kill the node child; stop it by PID.
- Key Learning: scratch live Jest against the real project: config with `rootDir` = repo, `modulePaths: ['<rootDir>/node_modules']`, babel-jest `configFile` = repo babel.config.js, run with `--runTestsByPath` (testMatch does not find files outside the repo).
- Key Learning: the hbc bundle string table concatenates strings, so grepping it for `sb_secret_` hits supabase-js's own `startsWith('sb_secret_')` literal — not a leaked key.
- Decision: Edge Functions are linted out (`.eslintrc.json` ignores `/supabase/functions/*`, Deno `npm:` imports). Deploying them is an outward action — needs explicit user approval.
- Decision: account-deleted confirmation crosses the redirect to Welcome via a tiny Zustand store (`useAccountDeletedNotice`), cleared when Welcome unmounts.

## Session notes 2026-10-20 (T041, delete-account deploy)

- Decision (user-approved): an email link opened without the PKCE verifier is `link_expired_or_used` (same UX as expired). `exchangeEmailLinkCode({ code })` is the only email-link code exchange; the callback route calls it, never for a Google sign-in in flight.
- Key Learning: auth-js `exchangeCodeForSession` returns `data.redirectType` ('recovery' or null) at runtime, but `AuthTokenResponse` type omits it — read with a narrow cast. Missing verifier → `AuthPKCECodeVerifierMissingError` (status 400, code `pkce_code_verifier_not_found`), returned as `error`, not thrown.
- Key Learning: nothing subscribes to `onAuthStateChange`; `['auth','session']` changes only via explicit `setQueryData`/refetch. So a recovery-link session stays out of the guard → user stays in `(auth)` on reset-password.
- Key Learning: deployed Edge Function with verify_jwt answers 401 to no-auth and to the anon key as bearer.
- Key Learning: Supabase default SMTP only delivers to project team-member addresses and ~2 emails/hour — real email tests need a user-supplied inbox.
- Do-Not-Repeat: [2026-10-20] `adb shell input keyevent 82` opens the RN dev menu in a debug build (can trigger reload). Use KEYCODE_WAKEUP only.
- Do-Not-Repeat: [2026-10-20] Polling `uiautomator dump` in a loop on the swiftshader AVD while it is ANR-ing makes it worse; after host sleep, cold-boot the emulator (`adb emu kill`, relaunch `-no-snapshot-load`) and tap "Wait" until settled before driving UI.

- [2026-10-20] Permissions live in `.claude/settings.local.json` (git-ignored). User final choice (2026-10-20, reversed dontAsk same day): `defaultMode: acceptEdits` — routine = allow, sensitive = ask, unmatched = normal prompt. NEVER use dontAsk (it auto-denies normal work and ask rules). Run one plain command per call to stay inside allow rules. Never allow `adb exec-out *` (runs any device shell incl. run-as) and never add an ask pattern like `*integration*` (mocked tests live in `tests/integration/`).
