# Design System — Implementation Bridge

This document is a bridge between **approved visual design** and **implementation**. It does
**not** duplicate the full visual design specification.

## Sources of truth

- `specs/DESIGN.md` — the visual source of truth (colors, spacing, typography, etc.).
- The approved **Component Showcase** — also a visual source of truth for how components should
  look/behave.
- **This file** — defines implementation *mapping* only: how approved design becomes typed
  tokens and shared components in code. It does not invent values.

If `specs/DESIGN.md` is still a placeholder (see that file), no token values or visual
specifics are assumed here — they are filled in once the approved spec is copied in.

## Ratified implementation rules (Constitution Principle V + related decisions)

- One purpose = one shared component. Do not create a second component for a pattern that already
  has one.
- No duplicate visual/component patterns — similar appearance does not justify a duplicated
  implementation (see below).
- One icon family (Solar Icons, through `src/components/Icon.tsx`, ADR-031) — no mixing icon sets.
- Badge radius = 4px.
- Default surfaces have no visible border.
- Subtle elevation for standalone surfaces (not borders).
- Borders/rings are reserved for semantic states (error, focus, selected), not decoration.
- One shared input family — text inputs share a common base rather than each screen rolling its
  own.
- Every input or field placeholder is `typography.secondary.fontSize`; a typed or chosen value
  keeps its own size.
- `BottomNavigation` appears only on root/tab screens, never on nested/detail screens.
- Design values come from typed tokens (`design-system/tokens`), never arbitrary inline values
  (no magic hex colors, no ad hoc spacing numbers in component code).

## "Similar appearance ≠ duplicated implementation"

If two places in the app look alike, that is a signal to **reuse** the existing shared component
(possibly with a prop/variant), not to build a visually-similar one-off. New components are only
justified when the *purpose* differs, not when only the *content* differs.

## Expected reusable components

These are expected to exist once implementation begins (created per-feature, not now):

- `Button`
- `Badge`
- `TextInput`
- `PhoneInput` (if needed)
- `NotesInput`
- `SearchInput`
- `MoneyInput`
- `FormSelector`
- `SegmentedControl`
- `TransactionRow`
- `PersonRow`
- `AppHeader`
- `BottomNavigation`
- `BottomSheet` — the only overlay primitive: pickers, forms, confirmations and notices all open
  in it (no separate dialog component)
- `StateView` — every empty, error and no-results state (DESIGN.md §21)
- `Toast` / feedback component
- `IconWords` — words beside an icon (see below)

This list is a planning reference, not a build order — actual creation happens as features need
them, following the "one purpose = one shared component" rule.

## Words beside an icon

Words beside an icon (a badge, a tick, a chevron) are written with `IconWords`, never a bare
`Text`: Tajawal draws Arabic high in its line, and `IconWords` lowers it by the size its own style
gives. The amounts are `arabicDrop` in the theme tokens. It adds no box, so pass the icon as `icon`
or `end`, or leave both out where the words sit in a box of their own. `stacked`: a second line
sits under the words. `keepDeepTail`: words whose tail already reaches the middle stay.

Outside it: inputs (`TextInput`, `SearchInput`) and a block of lines lowered as one
(`FormSelector`) keep the hooks in `opticalCentring.ts`, and Home's "Link account" line has its own
amount.

## A list you choose from, in a sheet

Rows are `choiceRow.height` (48) with full-width dividers, and the chosen one has the tick. A
name goes through `IconWords` with `middle="body"` and a count or code with `middle="digits"`, so
they share the middle of the flag, icon or tick. Its sheet is `compact`.

No scroll bar shows anywhere in the app: lists and scrolling screens are `AppFlatList` and
`AppScrollView`, never React Native's own.

## What this document does not do

- It does not set concrete token values (colors, spacing scale, type scale) — those come from
  `specs/DESIGN.md`.
- It does not create any component code — that happens during feature implementation.
