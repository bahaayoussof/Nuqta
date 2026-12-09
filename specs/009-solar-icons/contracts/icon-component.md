# Contract: `<Icon>` (src/design-system/Icon.tsx)

This is the only way any screen or component draws an icon (FR-001, FR-002). Every drawing comes
from `@solar-icons/react-native`, the app's only icon package (FR-012).

## Props

| Prop | Type | Required | Default | Notes |
|---|---|---|---|---|
| `name` | `IconName` | yes | — | One of the 41 names in [data-model.md](../data-model.md). An unknown name is a type error. |
| `color` | `string` | yes | — | A colour from the existing tokens (`useColors()`), as call sites pass today. It is passed on as the SVG `color`, and every stroke and fill uses `currentColor`. |
| `size` | `number` | no | `icon.size` (24) | Call sites keep today's offsets (`icon.size - spacing.space1` and so on). |
| `variant` | `'broken' \| 'bold'` | no | `'broken'` | `'bold'` type-checks only with a `BoldIconName` (`home`, `users`, `bill`, `confetti`, `settings`). Only the bottom navigation passes it. |

There are no other props. In particular there is no `strokeWidth` prop and no `alt` prop: the
stroke is fixed and icons stay decorative.

## Guarantees

1. The drawing receives `strokeWidth = icon.strokeWidth` (1.75) on every render (FR-005).
2. No accessibility label is added. Screen-reader output stays the one each call site already gives (FR-017).
3. There is no mirroring. Call sites keep choosing `arrowLeft`/`arrowRight` and `chevron*Left`/`Right` by `rtl`, exactly as today (FR-010).
4. Rendering is synchronous and has no side effects.

## Import rules, enforced by ESLint `no-restricted-imports` (R4)

| File | `@solar-icons/react-native/<style>/<name>` | Barrel or root (`@solar-icons/react-native`, `…/<style>`) |
|---|---|---|
| `src/design-system/Icon.tsx` | allowed | **error** |
| every other file | **error** (FR-001) | **error** (FR-003) |

The lint messages name the rule and the cost ("FR-003: barrel import pulls ~1,747 modules / 4.6 MB;
import `@solar-icons/react-native/<style>/<name>`"). The rule runs in `npm run lint` and in the
pre-commit hook. lucide-react-native is uninstalled, so any import of it fails type checking and
bundling.

## Bottom navigation usage

The tab-to-icon map is `home → home`, `persons → users`, `transactions → bill`,
`occasions → confetti`, `settings → settings`. Each tab renders
`variant={tab.selected ? 'bold' : 'broken'}`. "Coming soon" tabs are never selected, so they are
always Broken (FR-009).
