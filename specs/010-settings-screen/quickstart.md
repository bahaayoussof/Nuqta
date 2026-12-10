# Quickstart / Validation: 010 Settings Screen

**Spec**: [spec.md](spec.md) | **Contract**: [contracts/settings-ui.md](contracts/settings-ui.md)

How to prove 010 works once implemented. Automated checks first, then the phone pass. Jest is not
proof of device behaviour; appearance, status bar and layout are checked on the phone.

## 0. Prerequisites

- Branch `feature/010-settings-screen`, dependencies installed (no new ones in 010).
- Phone `6f0d74d8` on the **DEV build** (owner preference): `android/gradlew -p android assembleDebug`,
  `adb -s 6f0d74d8 install -r android/app/build/outputs/apk/debug/app-debug.apk`, own Metro on a free
  port + `adb reverse tcp:8081 tcp:<port>` (never reuse another session's Metro). The new Solar icons
  are JS only, but a fresh debug build avoids a stale bundle.
- Account "Tester 005" stays intact; no seed data written into it without owner OK.
- Theme on the phone: `adb shell cmd uimode night yes|no`. Offline: Wi-Fi off + airplane on.

## 1. Automated gates

```bash
npm run typecheck   # 0 errors
npm run lint        # 0 errors
npm test            # all green; 009 baseline 929 passed / 59 skipped + new 010 tests
```

Expected new/changed suites (research R11): `tests/unit/settings/appearance.test.ts`,
`tests/unit/settings/placement.test.ts`, `tests/integration/settings/settings-screen.test.tsx`,
`tests/unit/sync/syncIndicator.test.ts` (synced row now rendered).

## 2. Appearance (US2, SC-003, SC-004)

| # | Steps | Expected |
|---|---|---|
| 2.1 | Uninstall/reinstall (OnePlus refuses `pm clear`), sign in, open Settings | "تلقائي" selected; app follows phone mode |
| 2.2 | Phone light → pick "داكن" | Every visible surface and the status bar turn dark within 1 s; still on Settings |
| 2.3 | With Dark: visit all 5 tabs, a details screen, a form, a sheet (filter), a dialog (sync row tap), About | All dark |
| 2.4 | With Dark: `cmd uimode night no` | App stays dark |
| 2.5 | Pick "تلقائي", toggle `cmd uimode night yes/no` | App follows within 2 s on the open screen, also with a dialog open |
| 2.6 | Pick "فاتح", phone dark, force-stop, go offline, cold start | First screen after the launch screen is light; no dark frame; "فاتح" selected |
| 2.7 | Sign out → Welcome; sign back in | Chosen mode kept throughout |
| 2.8 | TalkBack on the control | Each option read with its name and selected state |

## 3. Sync row (US1b, SC-008, SC-009)

| # | Steps | Expected |
|---|---|---|
| 3.1 | Open Home, Persons, Transactions, Occasions in each state below | No strip/row on any of them; record badges still shown |
| 3.2 | Online, nothing pending → Settings | No sync row (owner change 2026-12-09) |
| 3.3 | Sync finishes with Settings open | "كل تعديلاتك متزامنة", cloud-check icon, no chevron, for ~2 s (`SYNCED_FLASH_MS`), then the row is gone |
| 3.4 | Offline, make 1 / 3 / 11 changes → Settings | Pending text with today's forms (1 and 11 base, 3 "Few"); tap → foreground-only dialog |
| 3.5 | Go online with Settings open | Syncing N % + thin bar, then synced in place |
| 3.6 | Blocked change (cerebrum 2026-12-08 injection method, debug build) | Attention text, warning icon, chevron; tap → Needs Attention |
| 3.7 | TalkBack on, state changes while on Settings | Announced as today (state change, 25/50/75 %, 100 %) |

Sign-in-required / deletion states: covered by the rendered tap tests; phone check only if the
owner asks (they need account-level setups).

## 4. Settings screen, About, Version (US1, US3, SC-001, SC-002, SC-005, SC-006)

| # | Steps | Expected |
|---|---|---|
| 4.1 | Tap Settings tab from each tab | Screen opens, gear Bold, "selected" announced, no toast |
| 4.2 | Read the rows | Every export row in the export's order (spec rows table); the six unbuilt rows (اللغة, النسخ الاحتياطي, استعادة البيانات, تصدير البيانات, سياسة الخصوصية, الدعم والمساعدة) only show "لسه هيتعمل"; حذف الحساب (red) opens the Account delete confirmation (cancel it) |
| 4.3 | Account row, then header account button | Account screen each time; Back → Settings |
| 4.4 | Version row | "0.1.0", left-to-right, no chevron, tap does nothing |
| 4.5 | About row | About screen, no tab bar: app name, "حقوق الأيقونات", credit line exactly, LTR; Back → Settings |
| 4.6 | Largest font size | Labels and the control wrap, nothing cut off, targets ≥ 44 dp |
| 4.7 | Light and dark screenshots of Settings and About | Match the export's grouped look within the tokens |
| 4.8 | Check the two new icons (palette, cloud-check) at row size next to Arabic text | Drawings read correctly (owner judges) |

English pass (optional, owner call): temporary `appLanguage = 'en'`, release rebuild, check mirrored
rows/chevrons and English labels, then revert (restore CRLF).

## 5. Evidence

Screenshots under `D:/Android/nuqta-010-evidence/` (outside the repo); never delete earlier evidence,
move it to `old/`.
