# Quickstart: validating Persons (002)

How to prove the feature works once implemented. Details live in `data-model.md` and
`contracts/`; this file only lists the checks.

## Prerequisites

- `.env` with `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (dev project).
- `.env.test.local` with the two existing confirmed test users (`SUPABASE_TEST_USER_A_*`,
  `SUPABASE_TEST_USER_B_*`) — same accounts as the auth RLS test.
- Migrations `0003_create_persons.sql`, `0004_persons_rls.sql` (applied 2026-10-21) and
  `0005_persons_relationship_notes.sql` applied to the dev project (each apply is a separate,
  user-approved step). Without `0005` the app's persons queries fail (unknown columns).
- Android emulator + debug build per `.wolf/STATUS.md` §Useful commands.

## 1. Static checks

```sh
npm run typecheck
npm run lint
```

Expected: both clean.

## 2. Unit + mocked integration tests

```sh
npm test
```

Expected: existing auth suites still pass; new persons suites pass:
schema (name/phone incl. Arabic-Indic digits), `deriveBalance` (zero, positive, negative,
all-received, all-paid, integers only), `formatAmount`, search normalization/order, repository
error mapping, create/update/archive flows with invalidation and `not_found`.

## 3. Live RLS isolation

```sh
npm run test:integration
```

Expected: `contracts/rls-policies.md` G1–G12 pass against the dev project; the auth
`profiles` suite still passes. Clients cannot delete persons, so the suite archives the rows it
creates instead of removing them; they are removed only if the test accounts are deleted.

## 4. Database advisors

Run the Supabase security and performance advisors on the dev project. Expected: no new warning
for `persons` (RLS enabled, policies use `(select auth.uid())`, FK indexed).

## 5. Device walkthrough (Arabic first, then English)

| #   | Step                                                                                                                                              | Expected                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Sign in, open the `الأشخاص` tab                                                                                                                   | Header: `Users` badge, `الأشخاص`, subtitle, `ضيف شخص` button; bottom bar shows all five tabs in canonical order, Transactions/Occasions/Settings dimmed (DA6); search field with filter icon; empty state with add action (no chips)                                                                                                                                                                   |
| 2   | Tap `ضيف شخص`, add `محمد`, no phone                                                                                                               | Form matches `add_edit_person` export (grouped name/phone/relationship/notes fields, info note, `حفظ الشخص` pinned bottom); toast `تم حفظ الشخص`; row shows `0` (muted, no currency) + `خالص`, no caption line; chips `الكل (1)` `عنده (0)` `عليك (0)` `خالص (1)` (since 005 FR-030: `الكل (1)` `عليك (0)` `عنده (0)` `خالص (1)`); `سجل الأشخاص` / `مرتبة أبجدياً` header and balance footnote visible |
| 3   | Add another `محمد` with `٠١٠١٢٣٤٥٦٧٨`                                                                                                             | Saved as a second person; details show `01012345678` LTR                                                                                                                                                                                                                                                                                                                                               |
| 4   | Phone `12ab` / name only spaces / 101 chars                                                                                                       | Inline localized errors; nothing saved                                                                                                                                                                                                                                                                                                                                                                 |
| 5   | Search `احمد` when `أحمد` exists                                                                                                                  | Found (letter folding)                                                                                                                                                                                                                                                                                                                                                                                 |
| 6   | Search nonsense                                                                                                                                   | No-results state with clear action                                                                                                                                                                                                                                                                                                                                                                     |
| 7   | Open a person                                                                                                                                     | Matches `person_details_canonical` except the record-transaction CTA and transaction rows (no transactions yet): back arrow points right in Arabic; name title + `relationship • phone` subtitle; edit + call icon actions (call only with a phone); balance summary `صافي الحساب`, `0 ج.م`, `خالص`; `سجل المعاملات المشتركة` + empty state; notes card when notes saved; delete button; no bottom bar |
| 8   | Tap the header edit icon, change name, clear phone, save                                                                                          | Form titled `تعديل بيانات الشخص`, pre-filled; new name in list and details; phone gone                                                                                                                                                                                                                                                                                                                 |
| 9   | On Person Details tap `حذف الشخص` at the bottom (destructive-outline) → Cancel, then again → Confirm                                              | Cancel: nothing changes. Confirm: back to list, person gone, toast                                                                                                                                                                                                                                                                                                                                     |
| 10  | Airplane mode, add a person                                                                                                                       | Inline error, typed values kept; back online → save works, one person created                                                                                                                                                                                                                                                                                                                          |
| 11  | Run the app in English (no in-app language switch exists until Settings; use a temporary local `lng: 'en'` in `src/i18n/index.ts`, not committed) | All copy English, layout LTR, chevrons mirrored                                                                                                                                                                                                                                                                                                                                                        |
| 12  | Dark theme                                                                                                                                        | Tokens only, readable, no bright borders                                                                                                                                                                                                                                                                                                                                                               |
| 13  | Sign out, sign in as user B                                                                                                                       | None of A's persons visible                                                                                                                                                                                                                                                                                                                                                                            |
| 14  | Add `سارة` with relationship `صديق مقرب`, phone `01012345678`, two-line notes                                                                     | Row caption `صديق مقرب`; details subtitle `صديق مقرب • 01012345678`; notes card `ملاحظات التواصل` with both lines; 51-char relationship / 501-char notes → inline errors, nothing saved                                                                                                                                                                                                                |
| 15  | Search `صديق`                                                                                                                                     | `سارة` found by relationship                                                                                                                                                                                                                                                                                                                                                                           |
| 16  | Tap chip `عنده`, then `الكل`; tap the filter icon → sheet; pick `عليك` → `تطبيق`; reopen → `مسح الكل` → close (X), then back key, then scrim      | `عنده`/`عليك`: no-results state (everyone is `خالص` until Transactions) with one clear action; sheet matches `filter_bottom_sheet_canonical` layout with only `حالة الرصيد`; Apply selects the `عليك` chip; Clear resets to `الكل` inside the sheet; X/back/scrim close without changing the chip                                                                                                      |
| 17  | On Person Details of a person with a phone, tap the call icon                                                                                     | Device dialer opens with the number pre-filled (no call placed)                                                                                                                                                                                                                                                                                                                                        |
| 18  | Tap Transactions / Occasions / Settings tabs                                                                                                      | No navigation; toast `هذه الميزة قريباً` above the bar; TalkBack/uiautomator shows them disabled                                                                                                                                                                                                                                                                                                       |
