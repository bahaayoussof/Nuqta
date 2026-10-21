# Quickstart: validating Persons (002)

How to prove the feature works once implemented. Details live in `data-model.md` and
`contracts/`; this file only lists the checks.

## Prerequisites

- `.env` with `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (dev project).
- `.env.test.local` with the two existing confirmed test users (`SUPABASE_TEST_USER_A_*`,
  `SUPABASE_TEST_USER_B_*`) — same accounts as the auth RLS test.
- Migrations `0003_create_persons.sql` and `0004_persons_rls.sql` applied to the dev project
  (applying them is a separate, user-approved step).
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

Expected: `contracts/rls-policies.md` G1–G11 pass against the dev project; the auth
`profiles` suite still passes. Clients cannot delete persons, so the suite archives the rows it
creates instead of removing them; they are removed only if the test accounts are deleted.

## 4. Database advisors

Run the Supabase security and performance advisors on the dev project. Expected: no new warning
for `persons` (RLS enabled, policies use `(select auth.uid())`, FK indexed).

## 5. Device walkthrough (Arabic first, then English)

| # | Step | Expected |
|---|---|---|
| 1 | Sign in, open the `الأشخاص` tab | Header: `Users` badge, `الأشخاص`, subtitle, `أضف شخص` button; bottom bar shows only Home + Persons, in canonical order (DA6); empty state with add action |
| 2 | Tap `أضف شخص`, add `محمد`, no phone | Form matches `add_edit_person` export (grouped fields, info note, `حفظ الشخص` pinned bottom); toast `تم حفظ الشخص`; row shows `0` (muted, no currency) + `خالص`; `سجل الأشخاص` / `مرتبة أبجدياً` header and balance footnote visible |
| 3 | Add another `محمد` with `٠١٠١٢٣٤٥٦٧٨` | Saved as a second person; details show `01012345678` LTR |
| 4 | Phone `12ab` / name only spaces / 101 chars | Inline localized errors; nothing saved |
| 5 | Search `احمد` when `أحمد` exists | Found (letter folding) |
| 6 | Search nonsense | No-results state with clear action |
| 7 | Open a person | Matches `person_details_canonical` minus unapproved items: back arrow points right in Arabic; name title + phone subtitle; edit icon action; balance summary `صافي الحساب`, `0 ج.م`, `خالص`; `سجل المعاملات المشتركة` + empty state; no "record transaction" button, call action or notes card; no bottom bar |
| 8 | Tap the header edit icon, change name, clear phone, save | Form titled `تعديل بيانات الشخص`, pre-filled; new name in list and details; phone gone |
| 9 | On Person Details tap `حذف الشخص` at the bottom (destructive-outline) → Cancel, then again → Confirm | Cancel: nothing changes. Confirm: back to list, person gone, toast |
| 10 | Airplane mode, add a person | Inline error, typed values kept; back online → save works, one person created |
| 11 | Run the app in English (no in-app language switch exists until Settings; use a temporary local `lng: 'en'` in `src/i18n/index.ts`, not committed) | All copy English, layout LTR, chevrons mirrored |
| 12 | Dark theme | Tokens only, readable, no bright borders |
| 13 | Sign out, sign in as user B | None of A's persons visible |
