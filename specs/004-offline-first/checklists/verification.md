# 004 Offline-First — Device Verification (T055)

## Devices and builds

| Device | Details | Used for |
|---|---|---|
| **Physical phone** | OnePlus NE2215 (10T), Android 15 / API 35, build NE2215_15.0.0.1302(EX01), 1080×2412 @480 dpi, USB serial `<serial>`; Wi-Fi 5 GHz (RSSI −51 dBm, 866 Mbps, validated). Offline = Wi-Fi disabled **and** airplane mode (this phone keeps Wi-Fi on in airplane mode). | 2026-12-02: performance (release), §3 English, F1, F3, F4, F6, F7, F9, F10, F11, F12 (en), F14 |
| Emulator `Nuqta_API_34` | API 34, software GPU (swiftshader) | earlier runs (marked "emulator"); A/B byte-identity checks |

Builds on the phone: `assembleRelease` (debug keystore). Temporary instrumented release builds for
timing only (instrumentation removed afterwards); clean release for functional checks; temporary
English release (`appLanguage = 'en'`, reverted); debug dev-client only to diagnose Keep mine.
Test account: disposable `D2` (DEV). A/B stores never opened on the phone.

Status: **T055 complete (2026-12-03)** — every device check run; F4 and F6 are **PASS with
deviation**, accepted by the product owner as known limitations for this release (see "Accepted
deviations").

## Release gate — store removal leaves no files

| Check | Result | Evidence |
|---|---|---|
| Normal removal, crash points P1/P2/P3 | PASS (emulator 2026-11-30) | no `nuqta-<id>.db/-wal/-shm` left |
| FR-017e remove inactive deleted-account data | PASS (emulator 2026-12-01) | only target removed; A/B md5 unchanged |
| F9 remove-anyway + force-stop | PASS (phone) | Welcome, no notice; F9X never on DEV |

## Performance (phone, release build)

| Criterion | Samples | Result |
|---|---|---|
| SC-002 save → visible ≤ 1 s | online ~205 rows: 1122 / 1154 / 1081 ms; online ~416 rows: 2421 / 2484 / 2318 ms; clean breakdown (418–420 rows): 2284 / 2243 / 2275 ms; true offline (414 rows): 2239 ms | before fix: **FAIL** (sort with `localeCompare` 2025–2094 ms / 420 rows). **After the approved fix (cached Intl.Collator + useMemo), 2026-12-03, n = 6, 429–434 rows: online 314 / 274 / 193 ms, offline 171 / 194 / 172 ms → PASS** (sort 4–10 ms) |
| SC-004 start ≤ 10 s | fixed clean release, n = 5: 2978 / 2961 / 2710 / 2851 / 2993 ms (server timestamp − connectivity on; clocks phone↔host ≤ 35 ms, host↔server ≤ 1 s) | **PASS** |
| SC-004 100 changes ≤ 60 s | 102 creates queued offline: first confirmed 2.32 s after connectivity, drained in 25.8 s (median 252 ms/op, p90 299, max 406, 0 failures); separate run 100 creates in 28.8 s | **PASS** (measured on the instrumented build before the scheduling fix; the in-pass send loop is unchanged) |

## Quickstart §3 offline walkthrough

| Step | Arabic | English (phone, release) |
|---|---|---|
| 1 fresh sign-in → preparing → server data | PASS (emulator) | PASS — preparing, tabs at ~2 s, 425 persons, SrvO1 |
| 2 offline relaunch → tabs, data | PASS (emulator) | PASS |
| 3 add / edit / archive offline → markers, offlinePending n = 3 | PASS (emulator, after indicator fix) | PASS — "Changes saved on this device: 3…", "Not synced yet", LTR |
| 4 relaunch offline → 3 pending | PASS (emulator) | PASS |
| 5 foreground-only copy; closed + online 2 min → DEV unchanged | PASS (emulator) | PASS |
| 5a open online → synced | PASS functionally (emulator) | PASS — all 3 on DEV 1.3–1.7 s after launch |
| 6 DEV: 1 new person, occasion v+1, archived once, no duplicates | PASS (emulator) | PASS — EnP1 ×1, SrvO1 v3 "EnNote", EnO2 archived v2 |

## Fault scenarios

| # | Device | Result | Evidence |
|---|---|---|---|
| F1 force-stop right after save (online) | phone | PASS | 0 DEV rows after kill; reopen → resent; exactly 1 F1X (v1), 1 local |
| F2 conflict | emulator / phone | Use saved PASS (emulator); Keep mine PASS (phone, F7) | |
| F3 archived remotely | phone | PASS | only "تجاهل" offered, confirm → issue gone; device note never on DEV, archived once |
| F4 revoked session | phone | **PASS with deviation** | revoke + offline change; after token expiry reconnect: nothing sent, data editable, new edit queued (F4X, F4Y not on DEV); re-sign-in → both on DEV exactly once. Deviation: while the app stayed in the foreground after reconnecting (60 s + background/foreground) the indicator kept the offline copy; `sign_in_required` appeared only at the next cold start |
| F5 sign-out dialogs | emulator / phone | PASS | incl. zero-change keep/remove layout; English dialog copy (phone) |
| F6 kill during preparing | phone | **PASS with deviation** | online: lists complete 425/1 (re-prepare < 2 s, not captured); offline: "تعذّر التحقق من جلستك" + Retry instead of needs-connection copy; Retry online → preparing → full data |
| F7 field merge, Keep mine | phone | PASS (after fix) | DEV v4: device phone + relationship, second session's notes. Before the fix Keep mine failed ("database is locked") |
| F8 release build | emulator | PASS | not debuggable, backup excluded, run-as refused |
| F9 delete-and-sign-out + force-stop | phone | PASS | Welcome signed out; re-sign-in = DEV data only (425/1); F9X never on DEV |
| F10 sync now with blocked ops | phone | PASS | dialog total 5, blocked 3 → Sync now → same counts, nothing deleted |
| F11 edit-then-undo | phone | PASS | Keep mine → no ops; DEV phone + notes = second session's, v2 unchanged |
| F12 Welcome notice | emulator (ar) / phone (en) | PASS | "Saved data is on this device…", no identity; re-sign-in → data back |
| F13 confirmed deletion keep/remove | emulator | PASS | |
| F14 force-stop after deletion confirm | phone | PASS | confirm "حذف نهائيًا", force-stop 0.3 s later; relaunch online → "حُذف الحساب" keep/remove; Remove → confirm → Welcome "تم حذف حسابك.", no notice; D2 404 user_not_found, 0 persons/occasions/profile rows |
| F15 deleted elsewhere | emulator | PASS | |
| F16 other account removes inactive entry | emulator | PASS | |

## Accepted deviations (known limitations, accepted 2026-12-03)

Neither is a full PASS. Both were verified safe on the phone; no fix in this release.

| # | Expected (quickstart §4) | Actual | Safe behavior (verified) | User-visible impact |
|---|---|---|---|---|
| F4 | Reconnect → indicator `sign_in_required` | While the app stays open after reconnecting, the indicator keeps the offline copy ("Changes saved on this device: n…"); `sign_in_required` appears at the next app start | Nothing is sent under the revoked session; data stays visible and editable; new edits queue; signing in again sends every queued change exactly once | A user whose session was revoked elsewhere is told to sign in only after reopening the app; until then the banner suggests waiting for connectivity |
| F6 | Kill during "preparing", reopen offline → needs-connection screen | "تعذّر التحقق من جلستك. حاول مرة أخرى." with Retry | Lists are never shown partially; nothing is opened or written; Retry when online → preparing → complete data | On a first-time setup interrupted offline, the message reads as a session error instead of "connect to the internet to prepare your data" |

Tracked in `.wolf/buglog.json` (`bug-004-f4-foreground-indicator`, `bug-004-f6-offline-session-error`).

## Defects found on the phone (fixed, with regression tests that fail without the fix)

- Keep mine / any exclusive write could fail with "database is locked" → `inTx` retries.
- Engine pulled every 2–3 s forever with a blocked head + queued ops → `nextAttemptAt` head-only.
- Engine ran every ~200 ms offline with many queued ops → queue-wide network backoff.

## Arabic UI polish (2026-12-03, phone)

Sign-out dialogs: short labels + hint below ("احتفظ وسجّل الخروج", "أزل وسجّل الخروج", "أزل على أي حال" full width); deleted-account dialog: "احتفظ بها" / "أزلها". All on one line in Arabic (screenshots ui_ar_*.png, ph_f14_dialog2.png); English checked on a temporary English release (ui_en_*.png).

## SQLite path (quickstart §5)

`files/SQLite/nuqta-<id>.db` — verified (emulator, run-as).
