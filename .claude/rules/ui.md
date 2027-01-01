---
paths:
  - "src/{app,components,features,theme,i18n,content}/**/*.{ts,tsx,json}"
---

# UI, Arabic and texts

`specs/DESIGN.md` is the visual source of truth; `specs/design-system.md` maps it to code.

## Components

- One purpose, one shared component. Look in `src/components/` before making one, and add a prop
  rather than a near copy.
- Lists and scrolling screens use `AppFlatList` and `AppScrollView`, never React Native's own.
- Pickers, forms, confirmations and notices open in `BottomSheet`. Empty, error and no-results states
  use `StateView`.

## Words beside an icon

Use `IconWords` (`src/components/IconWords.tsx`), never a bare `Text`, so that Arabic sits on the
icon's middle. See `specs/design-system.md`.

## Icons

The icons are Solar Icons, used only through `<Icon name="..." />`. Add a new one to the registry in
`src/components/Icon.tsx`, imported from its own subpath. ESLint enforces both.

## Styles

- Take colours from `useColors()`, and spacing, radius and type from `src/theme/tokens.ts`. MUST NOT
  add new inline hex colours; the ones already in components are not a pattern to copy.
- Build any style sheet that sets a font size, weight or family with `createStyles`, which follows
  the live language. Plain `StyleSheet.create` is for sheets with no text styles.
- Recommended: check a visual change in light and dark, and in Arabic and English.

## Right to left

- Use `marginStart`, `paddingEnd`, `start` and `end`, not left and right. Mirror only icons that show
  a direction.
- Join mixed Arabic and Latin text with `joinIsolated` or `isolate` (`src/lib/bidi.ts`).

## Texts

- Every text the user sees comes from i18next, in both `src/i18n/locales/ar/` and `en/`. There is no
  fallback language: a missing key shows as a key.
- Arabic is the main language: natural and simple, not accounting jargon.
- Digits are Latin in both languages. Format with `src/lib/money.ts` and `src/lib/dates.ts`.
- A key built with a template (`` t(`types.${x}`) ``) MUST be added to `TEMPLATES` in
  `tests/unit/i18n/completeness.test.ts`. A new namespace goes in `src/i18n/index.ts` and in that test.
