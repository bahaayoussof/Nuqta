# Quickstart: validating Occasions (003)

How to prove the feature works once implemented. Details live in `data-model.md` and
`contracts/`; this file only lists the checks.

## Prerequisites

- `.env` (dev project) and `.env.test.local` with the existing confirmed test users A and B
  (same accounts as the auth and persons RLS suites).
- Migrations `0006_create_occasions.sql` and `0007_occasions_rls.sql` applied to the dev project —
  a separate, user-approved step. Without them the Occasions tab shows the load error.
- Android emulator `Nuqta_API_34` + debug APK + Metro per `.wolf/STATUS.md` (boot from a Bash
  `run_in_background` task, `adb reverse tcp:8081 tcp:8081`). No native dependency is added (B1 =
  A), so the existing debug APK works; Metro reload is enough.

## 1. Static checks

```sh
npm run typecheck
npm run lint
```

Expected: both clean; `prettier --check` clean on changed files only.

## 2. Unit + mocked integration tests

```sh
npm test
```

Expected: all existing auth + persons suites still pass; new occasions suites pass — schema
(title/type-unselected/notes), `dates.ts` (format ar/en Latin digits, no day shift, `monthGrid`
incl. Feb 2028, Saturday/Sunday week start), type list ↔ icons ↔ ar/en labels, `occasions`
namespace key parity, repository error mapping, title search with Arabic folding, mocked
create/list-order/update/archive/`not_found`/invalidation/double-submit.

## 3. Live RLS isolation

```sh
npm run test:integration
```

Expected: `contracts/rls-policies.md` G1–G12 pass; auth `profiles` and persons G1–G12 suites still
pass. The suite archives the occasions it creates (no client delete).

## 4. Database advisors

Supabase security + performance advisors on the dev project. Expected: no new warning for
`occasions` (RLS on, `(select auth.uid())`, FK indexed). Fresh-table `unused_index` INFO is fine.

## 5. Device walkthrough (Arabic first, then English)

| # | Step | Expected |
|---|---|---|
| 1 | Sign in as A; tap the `المناسبات` tab | Navigates (no coming-soon toast); header `سجل المناسبات` + `أضف مناسبة`; search field without filter icon; empty state with add action; Transactions/Settings still dimmed |
| 2 | Tap `أضف مناسبة` | Form matches `add_edit_occasion_unified_inputs` (close, title, `دفتر المناسبات`, cake well + caption, grouped title/type/date/notes, info note, pinned `حفظ المناسبة`); **type shows placeholder, nothing preselected**; date empty; no bottom bar |
| 3 | Save with empty title and no type | Inline errors under title and type; nothing saved |
| 4 | Title `فرح إسلام`, type → sheet → `زفاف / فرح`, date → sheet → 12 Jul 2025, save | Toast `تم حفظ المناسبة`; row: cake icon, `فرح إسلام`, `زفاف / فرح • 12 يوليو 2025`, badge `لا معاملات`, chevron pointing left; `إجمالي المناسبات (1)` / `مرتبة حسب الأحدث`; footnote |
| 5 | Add `سبوع ندى` (newborn, no date) and `كتب كتاب كريم` (marriage contract, 15 Jun 2025) | Order: فرح إسلام, كتب كتاب كريم, سبوع ندى (undated last); caption of undated = type only |
| 6 | Add a second `فرح إسلام` | Separate row, no warning |
| 7 | Date sheet: navigate months/years, check weekday header starts Saturday, today marked; pick a date then reopen → `مسح التاريخ` | Arabic month names, Latin digits, RTL arrows; clearing removes the date |
| 8 | Title 101 chars / notes 501 chars | Inline errors; nothing saved |
| 9 | Search `اسلام` / nonsense | Folding finds `إسلام`; nonsense → no-results with clear action |
| 10 | Open `فرح إسلام` | Details: back points right, title, subtitle `زفاف / فرح • 12 يوليو 2025`, edit icon, `المعاملات المرتبطة` + empty state, no balance card, delete button at bottom, no bottom bar; with notes → notes card |
| 11 | Edit: change type to `خطوبة`, clear date, add two-line notes, save | Pre-filled form titled `تعديل المناسبة`; details + list updated without refresh; list re-sorted (now undated) |
| 12 | Delete → Cancel, then Delete → Confirm | Cancel: nothing changes. Confirm: back to list, row gone, toast `تم حذف المناسبة` |
| 13 | Airplane mode, save a new occasion | Inline error, values kept; online again → one occasion created |
| 14 | Dark theme | Tokens only; sheets, rows, calendar readable |
| 15 | English (temporary local `lng: 'en'` in `src/i18n/index.ts`, reverted, not committed) | All copy English, LTR, chevrons mirrored, week starts Sunday, `12 July 2025` |
| 16 | Sign out, sign in as B | None of A's occasions |
| 17 | Persons regression after the B2 extraction: Add/Edit/Details (Arabic light+dark, English LTR), keyboard open on Add, notes card, delete dialog, TalkBack labels | Identical to the 2026-10-22 recorded pass (layout, keyboard-lifted footer, notes card) |

Record results in `specs/003-occasions/checklists/design-review.md` (created at implementation).
