# Design Review — 002 Persons

**Date**: 2026-10-21 · **Method**: code review of the built screens against the Stitch exports
(`files/design/exports/*/screen.png` + `code.html`), `contracts/ui-screens.md` and DESIGN.md.
**No rendered screen was inspected** — the device walkthroughs are T067/T068 (gated). Items below
marked "code" are verified from source only.

## T060 — Export comparison

### Persons List — `persons_list_canonical`

| Item             | Export                                                                                                               | Built                                                                                                     | Result                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Header           | `primary` circle (`group`) + `الأشخاص` (20px extrabold) + caption subtitle; compact dark `ضيف شخص` with `person_add` | root variant, `Users` circle, title token 22/700, caption subtitle, compact primary `Button` + `UserPlus` | Pass (token sizes)                |
| Search           | surface, no border, search icon at start, placeholder `ابحث بالاسم أو الصلة...`, `tune` action                       | `SearchInput`, placeholder `ابحث بالاسم...`, no filter action                                             | Pass — approved DA1/DA2           |
| Filter chips     | `الكل (18)` …                                                                                                        | not built                                                                                                 | Pass — approved DA1               |
| Section header   | `سجل الأشخاص` bold `textSecondary` · `مرتبة أبجدياً` muted                                                           | same                                                                                                      | Pass                              |
| Rows             | one grouped surface, dividers; name + caption line; amount over badge at end                                         | `FormGroup` + `PersonRow`; name only; amount over badge                                                   | Pass — approved DA4               |
| Settled amount   | `0.00`                                                                                                               | `0` (`formatAmount`, 0–2 fraction digits, research R9 / DESIGN `1,000 ج.م`)                               | Pass — follows research R9; noted |
| Footnote         | centered muted caption                                                                                               | same copy                                                                                                 | Pass                              |
| BottomNavigation | 5 tabs                                                                                                               | Home + Persons only, canonical order                                                                      | Pass — approved DA6               |

### Person Details — `person_details_canonical`

| Item                   | Export                                                                                          | Built                                                                        | Result                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Header start           | circular back (`arrow_forward` in RTL), name 18px extrabold, subtitle `صديق مقرب • 01012345678` | `HeaderIconAction` mirrored arrow, name, subtitle = phone only (LTR isolate) | Pass — DA2                                                         |
| Header title size      | 18px (below list's 20px)                                                                        | was `title` 22 (same as root)                                                | **Fixed 2026-10-21**: detail/form titles now `headline` size, bold |
| Header end             | `edit` + `call` circles                                                                         | `Pencil` circle only                                                         | Pass — DA5                                                         |
| Balance card           | surface, radius lg, p-5, elevation-1, green blur blob                                           | same, no blob                                                                | Pass — DESIGN §17                                                  |
| Card label             | `صافي الحساب` 12px `slate-500` at start                                                         | `secondary` 13 `textSecondary` at start                                      | Pass (nearest token)                                               |
| Amount + currency      | 30px black amount, 14px **bold** muted currency, baseline                                       | `amountLarge`, tabular digits; currency was 15 regular                       | **Fixed 2026-10-21**: currency `secondary` size, bold              |
| Badge                  | centered under amount, `ليك فلوس`, 4px radius                                                   | `Badge size="summary"`, `balance.summary.*`                                  | Pass                                                               |
| Record-transaction CTA | dark full-width button                                                                          | not rendered                                                                 | Pass — Transactions feature                                        |
| History header         | `سجل المعاملات المشتركة` bold `textPrimary` + count badge + `مرتبة حسب الأحدث`                  | title only                                                                   | Pass — count/sort ship with Transactions                           |
| History body           | TransactionRows                                                                                 | shared `EmptyState` (`لا توجد معاملات بعد`), real data only                  | Pass                                                               |
| Notes card             | `ملاحظات التواصل`                                                                               | not built                                                                    | Pass — DA3                                                         |
| Delete action          | — (not in export)                                                                               | bottom full-width `destructive-outline` `حذف الشخص` → `Dialog`               | Pass — DA7                                                         |
| BottomNavigation       | none                                                                                            | none                                                                         | Pass                                                               |

### Add/Edit Person — `add_edit_person`

| Item      | Export                                                                                | Built                                                             | Result                                        |
| --------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------- |
| Header    | `X` at start, `إضافة شخص جديد` 16px bold, muted `دفتر الأشخاص` at end, bottom divider | form variant, same; edit title `تعديل بيانات الشخص`               | Pass (title weight now bold, matching export) |
| Identity  | `surfaceSubtle` circle with person icon + caption                                     | same, decorative/hidden from a11y                                 | Pass                                          |
| Form      | grouped surface: name (`*`), phone (`010XXXXXXXX`), notes                             | name + phone, `FormGroup` + grouped `TextInput`, phone digits LTR | Pass — DA3 (no notes)                         |
| Info note | `info` icon + balance note                                                            | same copy                                                         | Pass                                          |
| Footer    | pinned full-width dark button `حفظ الشخص` + check                                     | pinned primary `Button` + `Check`, loading state                  | Pass                                          |

### Delete confirmation (not exported)

Shared `Dialog`: title `حذف الشخص؟`, body (leaves list, records kept, cannot be undone), `إلغاء`,
destructive-outline `حذف` with loading; failure kept in the dialog via optional `errorText`
(approved 2026-10-21). Pass (code).

## T062 — DESIGN.md §54 checklist

| Item                                                 | Persons List                                                    | Person Details                                                       | Add/Edit Person                              | Delete Dialog                                       |
| ---------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------- |
| shared components reused                             | Pass                                                            | Pass                                                                 | Pass                                         | Pass                                                |
| no duplicate visual pattern introduced               | Pass                                                            | Pass (`BalanceSummary` is the §17 component)                         | Pass                                         | Pass                                                |
| design tokens used                                   | Pass                                                            | Pass                                                                 | Pass                                         | Pass                                                |
| no arbitrary values                                  | Pass                                                            | Pass                                                                 | Pass                                         | Pass¹                                               |
| input family consistent                              | Pass (`SearchInput`)                                            | n/a                                                                  | Pass (grouped `TextInput`)                   | n/a                                                 |
| badge radius is 4px                                  | Pass (`radius.badge`)                                           | Pass                                                                 | n/a                                          | n/a                                                 |
| row patterns consistent                              | Pass (`PersonRow`)                                              | n/a (no rows yet)                                                    | n/a                                          | n/a                                                 |
| BottomNavigation used only where allowed             | Pass (tab root)                                                 | Pass (none)                                                          | Pass (none)                                  | n/a                                                 |
| Arabic copy localized                                | Pass (T057 parity, all keys resolve)                            | Pass                                                                 | Pass                                         | Pass                                                |
| RTL behavior correct                                 | Pass (code) — device T067                                       | Pass (code: back arrow mirrors, phone LTR isolate) — device T067     | Pass (code: phone `ltrDigits`) — device T067 | Pass (code: `direction` set on Modal) — device T067 |
| dark mode token-safe                                 | Pass (code: `useColors` only, no hex) — device T067             | Pass (code)                                                          | Pass (code)                                  | Pass (code)                                         |
| accessible labels/focus/touch targets                | Pass (row label = name, amount, status; compact button hitSlop) | Pass (back/edit labels, header ≥44 hit area, summary a11y label)     | Pass (field labels, inline errors)           | Pass (`errorText` is an alert)                      |
| loading/error/empty states accounted for             | Pass (loading, error+retry, empty, no-results)                  | Pass (loading, error+retry, not-found + back to list, empty history) | Pass (loading, not-found, save error inline) | Pass (loading confirm, error kept)                  |
| destructive actions use shared destructive treatment | n/a                                                             | Pass (`destructive-outline`)                                         | n/a                                          | Pass                                                |

¹ `Dialog` `maxWidth: 400` and the default `AppHeader` height `56` predate this feature (auth
Phase 2); `BottomNavigation` `minHeight/minWidth: 44` is the touch-target minimum.

**Open (gated, device):** visual confirmation of all of the above in Arabic light/dark (T067) and
English LTR (T068); Hermes `Intl`/`localeCompare` output.

## Rendered alignment pass — 2026-10-21 (`Nuqta_API_34`, debug APK, Arabic, light + dark)

Screens compared side by side with the export `screen.png` files. Layout, header structure, card
and form grouping, badge placement, footnote, save/delete placement and RTL mirroring match the
tables above. Fixed in this pass:

| Screen   | Mismatch on device                                                                                                                                     | Fix                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Add/Edit | Latin name value (`Ahmed Ali`) pinned to the far (left) edge while label + icon sit at the start; Android aligns a field by its first strong character | grouped `TextInput` always aligns the value to the screen's start edge (default auth presentation unchanged) |
| List     | pressed row tint = `surfaceSubtle` = settled-badge surface → `خالص` badge disappeared while pressed                                                    | pressed tint = `background` (export `slate-50` hover) — code-level, press frame not captured on swiftshader  |
| List     | search/clear icons 24px, heavier than export `text-xl` (20px)                                                                                          | `icon.size - space1` (20), same as the other in-field icons                                                  |

Not changed:

- **Typography conflict — resolved 2026-10-21 (user approved option A):** the Android 14 AVD ships
  only `NotoNaskhArabic*`, so Arabic rendered in Naskh. Noto Sans Arabic v2.013 (official
  `notofonts/arabic` release, OFL, hinted TTF 400/500/600/700) is now bundled in
  `assets/fonts/NotoSansArabic/` and registered natively by the `expo-font` config plugin as one
  family `NotoSansArabic`; every text style sets the `fontFamily` token, `fontWeight` tokens pick
  the face. Device-verified (Arabic, light + dark): Persons List, Details, Add, Edit, Welcome,
  Sign In, Account — weights 400/500/600/700 distinct, no clipping, layout unchanged. Remaining:
  Latin letters fall back to system Roboto (font has none); ASCII digits now use the Noto Sans
  Arabic digit glyphs; input values sit ~3dp above their icon's centre (font metrics in the 22px
  body line; `includeFontPadding: false` did not change it). Stitch renders Cairo, so letterforms
  still differ slightly from the export images by design (approved font kept).
- **Font changed to Tajawal — 2026-10-21 (approved design-system change, DESIGN.md §8):** official
  Google Fonts files (`google/fonts/ofl/tajawal`, OFL) Regular/Medium/Bold in
  `assets/fonts/Tajawal/` with `OFL.txt`; Noto Sans Arabic removed. 600 tokens render Bold
  (Tajawal has no SemiBold). Applied when the app language is Arabic (Latin names/emails/digits in
  the Arabic UI use Tajawal's Latin); English keeps the system font. Device-verified on
  `Nuqta_API_34`, Arabic RTL, light + dark: Persons List, Details, Add, Edit, Account, Welcome,
  Sign In — weights distinct, no clipping, field labels/buttons/bottom navigation intact, input
  values now centred on their icons (the Noto offset is gone).
- Search placeholder after a live theme switch: 3 switches (light→dark→light→dark) — blank for one
  transition frame, then repainted every time. Not reproducible as persistent; no change.
- Settled amount `0` vs export `0.00` (research R9), BottomNavigation 2 tabs at half width each
  (DA6), header title sizes (tokens) — as recorded above.

## Scope revision 2026-10-21 / device pass 2026-10-22 (T089, T092)

DA1–DA6 revised (spec §Clarifications 2026-10-21). Migration 0005 applied to DEV first (T090).
Device `Nuqta_API_34`, debug APK, fresh Metro bundle (verified to contain the new copy), signed in
as T015 user A (one person, `Ahmed Ali`). Arabic RTL light + dark; English LTR (temporary
`lng: 'en'`, reverted).

| Screen / element                                                                                       | Export                                           | Result                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List — search placeholder `ابحث بالاسم أو الصلة...` + filter (`tune` → `SlidersHorizontal`) at the end | `persons_list_canonical`                         | ✅ match; relationship search `friend` finds `Ahmed Ali` via `Close friend`                                                                                                                                                                                                               |
| List — chips `الكل (1)` `عنده (0)` `عليك (0)` `خالص (1)`                                               | same                                             | ✅ pill chips, selected `primary`; counts derived. Row wraps instead of scrolling (DESIGN.md §20) — fits one line in ar and en                                                                                                                                                            |
| List — row caption (relationship)                                                                      | same (`صديق مقرب • …`)                           | ✅ caption under name, start-aligned, muted; no activity text (DA4)                                                                                                                                                                                                                       |
| List — chip with no matches                                                                            | not exported                                     | ✅ shared no-results + `مسح البحث والتصفية`                                                                                                                                                                                                                                               |
| Filter sheet                                                                                           | `filter_bottom_sheet_canonical`                  | ✅ handle, `tune` icon + `تصفية الأشخاص`, circular close, `حالة الرصيد` + SegmentedControl with status dots, `تطبيق` + `مسح الكل`; opens with the current filter; Clear resets the draft only; Apply commits + closes; Android back closes without change. Transactions fields not copied |
| Details — header `Close friend • 01001223456`, edit + call                                             | `person_details_canonical`                       | ✅ order matches (edit, then call at the far end); call opens the Google dialer with the number pre-filled, no call placed                                                                                                                                                                |
| Details — `ملاحظات التواصل` card                                                                       | same                                             | ✅ icon + title, two lines kept, start-aligned                                                                                                                                                                                                                                            |
| Add/Edit — relationship + notes grouped fields                                                         | `add_edit_person` (+ relationship, not exported) | ✅ same row style; notes multiline, icon on first line, regular weight; edit pre-fills                                                                                                                                                                                                    |
| Tabs — 5 canonical tabs, 3 coming-soon                                                                 | `persons_list_canonical` nav                     | ✅ dimmed `textDisabled`, uiautomator `enabled=false`; tap → Toast `هذه الميزة قريباً` above the bar, no navigation                                                                                                                                                                       |
| Dark theme — list, sheet                                                                               | n/a                                              | ✅ tokens only, readable                                                                                                                                                                                                                                                                  |
| English LTR — list, chips, tabs                                                                        | n/a                                              | ✅ mirrored, chips one line                                                                                                                                                                                                                                                               |

Fixed during the pass: coming-soon Toast was laid out but covered (tab-bar wrapper z-order) →
wrapper `zIndex`/`elevation` (buglog bug-029); Latin query in `SearchInput` aligned to the far edge
in RTL → start-edge `textAlign` (same fix as grouped TextInput); sheet handle invisible in dark
(`borderDefault`) → `borderStrong`.

Not exercised on device (covered by unit/mocked tests only): 51/501-char validation errors, scrim
tap and X close of the sheet, the call-failure Toast (the AVD has a dialer), Arabic-typed
relationship/notes (adb cannot type Arabic; Latin values used — Arabic copy itself renders
throughout). ~~Pre-existing: the open keyboard covers the pinned save footer on the form~~ —
fixed 2026-10-22, see below.

## Keyboard-safe form pass 2026-10-22 (DESIGN.md §10 "above the keyboard", §32)

Fix: `PersonForm` root is RN `KeyboardAvoidingView` (`behavior="padding"`, offset
`-insets.bottom`) — edge-to-edge Android ignores `adjustResize`. No new dependency. Device
`Nuqta_API_34`, Gboard open, T015 user A.

| Case                                                              | Result                                                                                                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Add — Arabic RTL, light, notes focused                            | ✅ footer + `حفظ الشخص` directly above the keyboard; focused field visible; tapping Save with keyboard open runs validation (`أدخل اسم الشخص.`) |
| Add — Arabic RTL, dark, name focused                              | ✅ same; tokens readable                                                                                                                        |
| Add — keyboard dismissed                                          | ✅ footer back at the bottom, layout unchanged from before the fix                                                                              |
| Edit — Arabic RTL, dark + light, notes focused                    | ✅ pre-filled values, Save above keyboard                                                                                                       |
| Add + Edit — English LTR, light (temporary `lng: 'en'`, reverted) | ✅ mirrored, Save above keyboard                                                                                                                |

Not exercised: an Edit save with the keyboard open (no data written this pass; the Add tap proves
the button receives presses). Seen, unrelated: after a live light→dark switch the empty
relationship placeholder rendered blank (same pre-existing `placeholderTextColor` behaviour noted
for search).
