# Contract: UI Screens and Copy — Transactions Sync (006)

Moved from 005 `contracts/ui-screens.md` (2026-12-03 split). All copy approved (005 clarify and U1,
2026-12-03), used verbatim. Visual source of truth: `files/design/DESIGN.md` §43, §54.

| Screen | Route | Structure (DESIGN.md) | Bottom nav |
|---|---|---|---|
| Needs Attention (changed) | existing `sync-issues.tsx` | transaction cards (person name + amount as the title line); `reason.dependencyMissing`; `reason.idCollision` (U9); cascade dialogs | — |

## Approved copy (verbatim — spec §Copy)

- `sync:cascade.*` (English `cascade.body` updated 2026-12-03:
  "Unsynced transactions to be permanently deleted from this device: {{n}}. All changes associated
  with them will be deleted too. These transactions will never be sent to the server and cannot be
  recovered.").

## Approved copy (U1) — changes in existing namespaces

| Key | Arabic | English | Note |
|---|---|---|---|
| `sync:reason.dependencyMissing` | لم يُعثر على الشخص أو المناسبة المرتبطة بهذه المعاملة. عدّلها أو تجاهلها. | The person or occasion linked to this transaction wasn't found. Edit it or discard it. | FR-021d |
| `sync:field.amount_minor` … `sync:field.note` | المبلغ / الشخص / المناسبة / النوع / التاريخ / الملاحظة | Amount / Person / Occasion / Type / Date / Note | conflict compare rows (`person_id` / `occasion_id` shown as names) |
| `sync:entity.transaction` | معاملة | Transaction | issue card label, if the card shows the entity |
| `sync:reason.idCollision` | تعذّر حفظ هذه المعاملة على الخادم لأن رقمها التعريفي مستخدم بالفعل. تجاهلها ثم سجّلها من جديد. | This transaction couldn't be saved on the server because its ID is already in use. Discard it, then record it again. | U9 dedicated reason (create `23505` + row not visible); actions: **Discard only** (no Retry); transactions only |

`sync:status.offlinePending` already counts every queued change including waiting ones; no new
"waiting for person" copy is shown (waiting = pending, spec Terms).

## Copy review checklist

- Arabic and English keys at parity (existing `i18nParity` test).
- `نهائيًا` the only spelling in approved texts.
- Every count `{{n}}`; no `count` interpolation anywhere new.
- Rendered in ar-RTL and en-LTR, light and dark (DESIGN.md §54) before sign-off.
