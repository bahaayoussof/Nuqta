# Data Model: Solar Icons (Broken)

**Feature**: 009-solar-icons | **Date**: 2026-12-09 (amended: one icon package)

This feature has no persistent data, no store change and no server change. The only "model" is the
icon registry inside `src/design-system/Icon.tsx`.

## Entities

### IconName

A string union with 41 members. It is the only way a screen or component refers to an icon. An
unknown name is a type error.

### IconVariant

`'broken'` (the default) or `'bold'`. `'bold'` is accepted only for `BoldIconName`, which is
`home | users | bill | confetti | settings`.

### Registry entry

For each `IconName`, the registry holds:
- `broken`: the component used for every normal render.
- `bold`: present only for the five `BoldIconName` entries.

Validation rules, each checked by a test, the type checker or lint:
1. Every `IconName` has a `broken` component.
2. `bold` exists for exactly the five tab names.
3. Every component is imported from `@solar-icons/react-native/<style>/<kebab-name>` (lint, R4). No other icon package exists (FR-012).

## Registry

The **Spec #** column refers to the Icon Mapping table in [spec.md](spec.md). The Solar export name
is the PascalCase file name plus `Icon` (`home` → `HomeIcon`, as read from `broken/home.mjs`). The
exact names are confirmed from the installed `.d.mts` files in the first task. The Bold imports are
aliased (for example `HomeIcon as HomeBoldIcon`), because both styles export the same name.

| IconName | Replaces (lucide) | Spec # | Broken source | Bold source |
|---|---|---|---|---|
| `add` | Plus | 29 | broken/add-circle | — |
| `alert` | AlertTriangle | 1 | broken/danger-triangle | — |
| `arrowDown` | ArrowDown | 2 | broken/arrow-down | — |
| `arrowUp` | ArrowUp | 3 | broken/arrow-up | — |
| `arrowLeft` | ArrowLeft | 4 | broken/arrow-left | — |
| `arrowRight` | ArrowRight | 5 | broken/arrow-right | — |
| `userHeart` | Baby | 6 | broken/user-heart (closest) | — |
| `book` | BookOpen | 7 | broken/book (closest) | — |
| `cake` | Cake | 8 | broken/cake | — |
| `calendar` | Calendar, CalendarDays | 9, 10 | broken/calendar | — |
| `calendarMark` | CalendarHeart | 11 | broken/calendar-mark (closest) | — |
| `check` | Check | 12 | broken/check | — |
| `chevronLeft` | ChevronLeft | 13 | broken/alt-arrow-left | — |
| `chevronRight` | ChevronRight | 14 | broken/alt-arrow-right | — |
| `chevronsLeft` | ChevronsLeft | 15 | broken/double-alt-arrow-left | — |
| `chevronsRight` | ChevronsRight | 16 | broken/double-alt-arrow-right | — |
| `clock` | Clock | 17 | broken/clock-circle | — |
| `cloudOff` | CloudOff | 18 | broken/cloud-off | — |
| `diamond` | Gem | 19 | broken/diamond | — |
| `gift` | Gift | 20 | broken/gift | — |
| `handShake` | HeartHandshake | 21 | broken/hand-shake (closest) | — |
| `home` | House | 22 | broken/home | bold/home |
| `info` | Info | 23 | broken/info-circle | — |
| `login` | LogIn | 24 | broken/login-2 | — |
| `notebook` | NotebookText | 25 | broken/notebook | — |
| `confetti` | PartyPopper | 26 | broken/confetti | bold/confetti |
| `pen` | Pencil | 27 | broken/pen | — |
| `phone` | Phone | 28 | broken/phone | — |
| `bill` | ReceiptText | 30 | broken/bill-list | bold/bill-list |
| `refresh` | RefreshCw | 31 | broken/refresh | — |
| `search` | Search | 32 | broken/magnifier | — |
| `settings` | Settings | 33 | broken/settings | bold/settings |
| `filter` | SlidersHorizontal | 34 | broken/tuning-2 (owner, 2026-12-30) | — |
| `columns` | (import review header) | 34 | broken/tuning-4 | — |
| `note` | SquarePen | 35 | broken/pen-new-square | — |
| `tag` | Tag | 36 | broken/tag | — |
| `user` | User | 37 | broken/user | — |
| `userAdd` | UserPlus | 38 | broken/user-plus-rounded | — |
| `account` | UserRound | 39 | broken/user-rounded | — |
| `users` | Users | 40 | broken/users-group-rounded | bold/users-group-rounded |
| `wallet` | Wallet | 41 | broken/wallet | — |
| `close` | X | 42 | broken/close | — |

**Totals**: 42 current icons become 41 names and 41 distinct Broken drawings, plus 5 Bold drawings.
That is 46 Solar icon files in the bundle and no other icon package.

## Call-site props that change type

Each of these props changes from a component (`LucideIcon`) to an `IconName`. Its behaviour stays
the same.

| Component | Prop |
|---|---|
| `Button` | `icon` |
| `TextInput` | `leadingIcon` |
| `AppHeader` and its `HeaderIconAction` | `leadingIcon`, `icon` |
| `BottomSheet` | `icon` |
| `FormScreen` | `identityIcon` |
| `FormSelector` | `icon` |
| `OccasionRow` | `icon` |
| `OptionList` | option `icon` |
| `SyncStatusBar` | `icon` |
| `CashFlowSummary` | internal tile icon |
| `DatePickerSheet` | internal `NavButton` icon |
| `occasionTypeIcon` | `Record<OccasionType, IconName>` |
| `SyncStatusIndicator` | its state-to-icon map |

The final list of props is confirmed from the code during the tasks; the names above come from the
current imports.
