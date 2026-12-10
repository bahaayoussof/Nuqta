# Quickstart: validating 011 Runtime Language Switch

## Prerequisites

- DEV build on the phone (OnePlus, Android 15) or the emulator (see the emulator memory note).
- Data on the account: several persons (Arabic and Latin names), occasions, transactions with
  decimals, enough rows to scroll on Persons and Transactions.

## Automated checks

```text
npm test                        # includes tests/unit/i18n/completeness.test.ts and language tests
npm run typecheck
npm run lint
```

Expected: all pass. To prove the completeness check works (SC-003), temporarily delete one key from
`src/i18n/locales/en/common.json` → the test fails naming it; restore. Temporarily add
`t('settings:doesNotExist')` to a screen → fails naming it; restore.

## Phone walk-through

1. **Switch (US1, SC-001)**: Settings → Language → English. Settings, header and tab bar turn
   English and left-to-right at once; no navigation; scroll position unchanged. Back to العربية.
2. **State kept (US1 sc. 6–7, SC-007)**: on Transactions type a search, apply a direction filter,
   scroll down; on Persons type a search, scroll down. Go to Settings, switch language, return to
   each tab: same search, filters, scroll; chip labels in the new language.
3. **Mirroring (US2)**: in each language check FAB side, header back action, row chevrons, list and
   section-title alignment, segmented control order, Home chart order (oldest month at the start
   edge), sheets and dialogs matching the screen. Close, add and search icons not flipped. About
   credit line and version read left-to-right in both.
4. **Every surface (US1 sc. 2, SC-002)**: in English open every tab, pushed screen, sheet and
   dialog; trigger a toast, each empty state, a form validation error, the sync-issues screen.
   No Arabic app text, raw key or wrong direction. Repeat in Arabic. Light and dark (SC-008).
5. **Formats (US5, SC-004)**: amount 1,234.50 → Western digits, ج.م / EGP; dates, month labels,
   date picker names in the language, digits 0–9; the largest-amount error shows "10".
6. **Restart (US4, SC-005)**: pick English, force-close, reopen ×3: English from the first screen,
   no flash. Sign out: auth screens English. Sign in again: English.
7. **First launch (US3, SC-006, FR-006)**: with nothing stored (clear app storage or fresh
   install): Arabic phone → app Arabic, العربية selected; English phone → English, English
   selected; French phone → Arabic. Each stores the picked language at once.
8. **No re-resolution (FR-005)**: after step 7, change the phone language (in the background, and
   across a restart): the app keeps its stored language.
