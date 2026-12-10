# Contract: UI Screens and Copy — Transactions (005)

Visual source of truth: `files/design/DESIGN.md` §5, §12, §14–17, §20, §22, §23, §26–31, §43, §54
and the exports `add_transaction`, `edit_transaction`, `transactions_list_canonical`,
`transaction_details` (typed tokens win; extras follow P7 — not built: share action, "this month"
chip, relative dates, footer quote, "registration date" wording; built: `الملف` link).

**Copy status**: all copy in this file is **approved** and must be used verbatim — the spec
clarify set (2026-12-03) and every other row (U1, approved 2026-12-03 with changes to
`form.helperReceived`, `form.helperPaid` and `delete.body`). The helper strings match spec US1 #2
and DESIGN.md §14. Counts use
`{{n}}`, never `{{count}}` (no plural rules, FR-028/P9). Arabic currency `ج.م`; amounts via
`formatAmount` (Latin digits); dates via `formatCalendarDate`.

## New shared components (DESIGN.md first, then code — Constitution V)

| Component        | DESIGN.md | Props (contract)                                                                                                  | Used by                                                          |
| ---------------- | --------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `MoneyInput`     | §14       | `value: string`, `onChangeText`, `direction: 'RECEIVED'\|'PAID'`, `error?: string`, `label`, `currency`, `helper` | Record / Edit Transaction                                        |
| `TransactionRow` | §15       | `personName`, `amountMinor`, `direction`, `occasionTitle?`, `date`, `syncState?`, `onPress`                       | Transactions list, Person Details history, Occasion Details list |

One component each; no screen-specific variants. Direction tone: `RECEIVED` → `received` (green),
`PAID` → `paid` (red) — unchanged and separate from balance colors (FR-030).

## Screens

| Screen                                             | Route                                              | Structure (DESIGN.md)                                                                                                                                                                                                                                  | Bottom nav                                       |
| -------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Transactions list                                  | `src/app/(app)/(tabs)/transactions.tsx`            | §29: AppHeader root (title, subtitle, record action; *since 010, 2026-12-10: title only, record = the screen's FAB, `010-settings-screen/contracts/settings-ui.md` §5b*) · SearchInput + filter action · FilterChips direction `الكل/استلمت/دفعت (n)` · section header + sort note · grouped `TransactionRow`s · EmptyState / no-results                                   | yes (tab enabled; removed from `comingSoonTabs`) |
| Filter sheet                                       | in list screen                                     | §30: BottomSheet · SegmentedControl direction · FormSelector person · FormSelector occasion · Apply / Clear                                                                                                                                            | no                                               |
| Add transaction                                    | `src/app/(app)/transaction/new.tsx` (`?personId=`) | §26: FormScreen close action · SegmentedControl `استلمت/دفعت` (default received, P8) · MoneyInput · FormSelector person / occasion / date · notes field · primary save                                                                                 | no                                               |
| Edit transaction                                   | `src/app/(app)/transaction/[id]/edit.tsx`          | same as record, pre-filled, edit title, save-changes label; an existing archived person/occasion stays selected and shown with `form.archivedSuffix` (US4 #3) until the user picks another active one                                                  | no                                               |
| Transaction details                                | `src/app/(app)/transaction/[id]/index.tsx`         | §31: AppHeader detail · amount + currency + direction badge · person row with `الملف` → Person Details · occasion (or none) · date · note card if present · sync badge · primary `تعديل المعاملة` · destructive-outline `حذف المعاملة` → shared Dialog | no                                               |
| Person Details (changed)                           | existing                                           | §28: real balance summary; CTA `سجّل معاملة مع {first name}` (active persons only); history header + count badge + sort note; `TransactionRow`s newest first; EmptyState                                                                               | no                                               |
| Occasion Details (changed)                         | existing                                           | linked list title + count; `TransactionRow`s newest first; EmptyState                                                                                                                                                                                  | no                                               |
| Occasions list (changed)                           | existing                                           | row count count-neutral `row.transactions`                                                                                                                                                                                                             | yes                                              |
| Persons list (changed)                             | existing                                           | real balances; FR-030 colors/labels; chips/sheet dots swapped                                                                                                                                                                                          | yes                                              |
| Needs Attention, Update required, Unreadable store | —                                                  | _(moved to 006 / 007 contracts/ui-screens.md)_                                                                                                                                                                                                         | —                                                |

Behavior rules: double-tap guard on save (`guardedMutate`); failed save keeps all values (SC-009);
inline errors under the field; archived person/occasion never offered as a new choice. Save-time
check (data-model §3): a **newly selected** person/occasion (record, or edit where the value differs
from the stored one) must still be active, else `errors.personArchived` / `errors.occasionArchived`
and the form keeps its values; an **unchanged** existing reference is not re-checked, even if it was
archived (it is not part of the field-scoped edit).

## Approved copy (verbatim — spec §Copy and color changes)

- `common:balance.row.*` / `common:balance.summary.*` swap (positive → `عليك` / `عليك فلوس` /
  "You owe", red `paid`; negative → `عنده` / `ليك فلوس` / "Owes you" / "You're owed", green
  `received`; settled unchanged).
- `sync:updateRequired.*`, `sync:unreadable.*`: _(moved to 007)_; `sync:cascade.*`: _(moved to 006)_.

## Approved copy (U1) — namespace `transactions` (new, ar/en parity test)

| Key                         | Arabic                                                                               | English                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `title`                     | المعاملات                                                                            | Transactions                                                                         |
| `subtitle`                  | سجل الاستلام والدفع                                                                  | Money received and paid                                                              |
| `add`                       | سجّل معاملة                                                                          | Record                                                                               |
| `search.placeholder`        | ابحث بالاسم أو المناسبة أو الملاحظة...                                               | Search by name, occasion or note...                                                  |
| `filter.action`             | تصفية                                                                                | Filter                                                                               |
| `filter.chip`               | {{label}} ({{n}})                                                                    | {{label}} ({{n}})                                                                    |
| `filter.all`                | الكل                                                                                 | All                                                                                  |
| `filter.title`              | تصفية المعاملات                                                                      | Filter transactions                                                                  |
| `filter.direction`          | نوع المعاملة                                                                         | Type                                                                                 |
| `filter.person`             | الشخص                                                                                | Person                                                                               |
| `filter.occasion`           | المناسبة                                                                             | Occasion                                                                             |
| `filter.anyPerson`          | كل الأشخاص                                                                           | All people                                                                           |
| `filter.anyOccasion`        | كل المناسبات                                                                         | All occasions                                                                        |
| `filter.apply`              | تطبيق                                                                                | Apply                                                                                |
| `filter.clear`              | مسح الكل                                                                             | Clear all                                                                            |
| `list.section`              | جميع المعاملات                                                                       | All transactions                                                                     |
| `list.sort`                 | مرتبة حسب التاريخ                                                                    | Sorted by date                                                                       |
| `direction.received`        | استلمت                                                                               | Received                                                                             |
| `direction.paid`            | دفعت                                                                                 | Paid                                                                                 |
| `empty.title`               | لا توجد معاملات بعد                                                                  | No transactions yet                                                                  |
| `empty.body`                | سجّل أول معاملة استلمتها أو دفعتها.                                                  | Record the first amount you received or paid.                                        |
| `noResults.title`           | لا توجد نتائج مطابقة                                                                 | No matching transactions                                                             |
| `noResults.clear`           | مسح البحث والفلاتر                                                                   | Clear search and filters                                                             |
| `form.titleNew`             | تسجيل معاملة                                                                         | Add transaction                                                                      |
| `form.titleEdit`            | تعديل معاملة                                                                         | Edit transaction                                                                     |
| `form.close`                | إغلاق                                                                                | Close                                                                                |
| `form.amount`               | المبلغ                                                                               | Amount                                                                               |
| `form.currency`             | ج.م                                                                                  | EGP                                                                                  |
| `form.helperReceived`       | سيُسجّل المبلغ كمبلغ مستلَم                                                          | This will be recorded as received                                                    |
| `form.helperPaid`           | سيُسجّل المبلغ كمبلغ مدفوع                                                           | This will be recorded as paid                                                        |
| `form.person`               | الشخص                                                                                | Person                                                                               |
| `form.personPlaceholder`    | اختر الشخص                                                                           | Choose a person                                                                      |
| `form.personSearch`         | ابحث بالاسم...                                                                       | Search by name...                                                                    |
| `form.occasion`             | المناسبة                                                                             | Occasion                                                                             |
| `form.noOccasion`           | بدون مناسبة                                                                          | No occasion                                                                          |
| `form.date`                 | التاريخ                                                                              | Date                                                                                 |
| `form.note`                 | ملاحظة                                                                               | Note                                                                                 |
| `form.notePlaceholder`      | أضف ملاحظة (اختياري)                                                                 | Add a note (optional)                                                                |
| `form.save`                 | حفظ المعاملة                                                                         | Save transaction                                                                     |
| `form.saveEdit`             | حفظ التعديلات                                                                        | Save changes                                                                         |
| `form.archivedSuffix`       | (محذوف)                                                                              | (deleted)                                                                            |
| `noPersons.title`           | لا يوجد أشخاص بعد                                                                    | No people yet                                                                        |
| `noPersons.body`            | لتسجيل معاملة، أضف الشخص أولاً.                                                      | To record a transaction, add the person first.                                       |
| `noPersons.add`             | ضيف شخص                                                                              | Add person                                                                           |
| `validation.amountRequired` | أدخل المبلغ.                                                                         | Enter the amount.                                                                    |
| `validation.amountInvalid`  | أدخل المبلغ بالأرقام فقط.                                                            | Enter the amount in numbers only.                                                    |
| `validation.amountTooSmall` | يجب أن يكون المبلغ أكبر من صفر.                                                      | The amount must be more than zero.                                                   |
| `validation.amountDecimals` | يُسمح برقمين بعد العلامة العشرية فقط.                                                | Use at most two decimal places.                                                      |
| `validation.amountTooLarge` | الحد الأقصى للمبلغ 10,000,000 ج.م.                                                   | The maximum amount is 10,000,000 EGP.                                                |
| `validation.personRequired` | اختر الشخص.                                                                          | Choose a person.                                                                     |
| `validation.noteTooLong`    | الملاحظة طويلة جدًا.                                                                 | The note is too long.                                                                |
| `details.title`             | تفاصيل المعاملة                                                                      | Transaction details                                                                  |
| `details.back`              | رجوع                                                                                 | Back                                                                                 |
| `details.amount`            | المبلغ المسجل                                                                        | Amount                                                                               |
| `details.person`            | الشخص                                                                                | Person                                                                               |
| `details.profile`           | الملف                                                                                | Profile                                                                              |
| `details.occasion`          | المناسبة                                                                             | Occasion                                                                             |
| `details.noOccasion`        | بدون مناسبة                                                                          | No occasion                                                                          |
| `details.date`              | التاريخ                                                                              | Date                                                                                 |
| `details.note`              | ملاحظة                                                                               | Note                                                                                 |
| `details.edit`              | تعديل المعاملة                                                                       | Edit transaction                                                                     |
| `details.delete`            | حذف المعاملة                                                                         | Delete transaction                                                                   |
| `details.backToList`        | العودة إلى المعاملات                                                                 | Back to transactions                                                                 |
| `delete.title`              | حذف المعاملة؟                                                                        | Delete this transaction?                                                             |
| `delete.body`               | ستتم أرشفة هذه المعاملة وإخفاؤها من القوائم والأرصدة.                                | This transaction will be archived and removed from lists and balances.               |
| `delete.cancel`             | إلغاء                                                                                | Cancel                                                                               |
| `delete.confirm`            | حذف                                                                                  | Delete                                                                               |
| `toast.saved`               | تم حفظ المعاملة                                                                      | Transaction saved                                                                    |
| `toast.deleted`             | تم حذف المعاملة                                                                      | Transaction deleted                                                                  |
| `errors.generic`            | تعذّر حفظ المعاملة. حاول مرة أخرى.                                                   | Couldn't save the transaction. Try again.                                            |
| `errors.notFound`           | هذه المعاملة غير موجودة أو تم حذفها.                                                 | This transaction doesn't exist or was deleted.                                       |
| `errors.personArchived`     | تم حذف هذا الشخص. اختر شخصًا آخر.                                                    | This person was deleted. Choose another person.                                      |
| `errors.occasionArchived`   | تم حذف هذه المناسبة. اختر مناسبة أخرى أو بدون مناسبة.                                | This occasion was deleted. Choose another one or no occasion.                        |
| `errors.storageFull`        | مساحة التخزين على جهازك ممتلئة، لذا لم يُحفظ شيء. أفرغ بعض المساحة ثم حاول مرة أخرى. | Your device storage is full, so nothing was saved. Free up some space and try again. |

## Approved copy (U1) — changes in existing namespaces

| Key                                                                                               | Arabic                  | English                            | Note                                                                                          |
| ------------------------------------------------------------------------------------------------- | ----------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| `persons:details.record`                                                                          | سجّل معاملة مع {{name}} | Record a transaction with {{name}} | DESIGN.md §28 CTA                                                                             |
| `persons:history.count`                                                                           | المعاملات: {{n}}        | Transactions: {{n}}                | badge, count-neutral (replaces `3 معاملات` example)                                           |
| `persons:history.sort`                                                                            | مرتبة حسب الأحدث        | Newest first                       |                                                                                               |
| `occasions:row.transactions`                                                                      | المعاملات: {{n}}        | Transactions: {{n}}                | replaces `transactions_zero/_one/_two/_few/_many/_other` (P9); `occasions.tsx:47-49` uses `n` |
| `occasions:history.count`                                                                         | المعاملات: {{n}}        | Transactions: {{n}}                |                                                                                               |
| `sync:*` keys (`reason.dependencyMissing`, `field.*`, `entity.transaction`, `reason.idCollision`) | —                       | —                                  | _(moved to 006)_                                                                              |

## Copy review checklist (item 10)

- Arabic and English keys at parity (existing `i18nParity` test extended to `transactions`).
- `نهائيًا` the only spelling in approved texts (tanween before the alef, e.g. `شخصًا`).
- No `EGP` in Arabic UI except as the English `form.currency`.
- Every count `{{n}}`; no `count` interpolation anywhere new.
- Direction words (`استلمت`/`دفعت`) never used for balance status; balance words (`عليك`/`عنده`)
  never used for direction.
- Rendered in ar-RTL and en-LTR, light and dark (DESIGN.md §54) before sign-off (SC-008).
