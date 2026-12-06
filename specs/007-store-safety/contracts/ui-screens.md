# Contract: UI States and Copy — Store Safety (007)

Moved from 005 `contracts/ui-screens.md` (2026-12-03 split). Copy is approved (005 clarify
2026-12-03) and used verbatim; exact text in [spec §Copy](../spec.md).

| Screen | Route | Structure (DESIGN.md) | Bottom nav |
|---|---|---|---|
| Update required (new state) | `(app)/_layout.tsx` guard | `updateRequired.*` + sign out (Keep / Remove → two `unreadable.*` confirmations) | no |
| Unreadable store (new state) | `(app)/_layout.tsx` guard | `init.upgradeFailed` + `init.retry` + `unreadable.remove` (never `init.rebuild`) | no |

## Approved copy (verbatim)

- `sync:updateRequired.*`, `sync:unreadable.*`, reuse of `sync:init.upgradeFailed` (spec §Copy).

## Copy review checklist

- Arabic and English keys at parity (existing `i18nParity` test).
- `نهائيًا` the only spelling in approved texts.
- The count of unsynchronized changes is stated as unknown, never estimated.
- Rendered in ar-RTL and en-LTR, light and dark (DESIGN.md §54) before sign-off.
