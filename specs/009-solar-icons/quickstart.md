# Quickstart: validating Solar Icons (Broken)

**Feature**: 009-solar-icons | Contract: [contracts/icon-component.md](contracts/icon-component.md) |
Registry: [data-model.md](data-model.md) | Decisions: [research.md](research.md)

`<scratch>` means the session scratchpad folder. Bundles and source maps never go into the repo.

## Q0 — Baseline bundle (before any source change)

```sh
npx expo export --platform android --source-maps --output-dir <scratch>/bundle-before
```

Record:
- the size in bytes of `<scratch>/bundle-before/_expo/static/js/android/*.hbc`
- the number of source-map entries under `node_modules/lucide-react-native/`

Expected: the lucide count is in the hundreds to thousands, because the root barrel is imported today.

## Q1 — Metro resolves the per-icon subpaths (R5)

Once the package is installed and `Icon.tsx` imports at least one Broken and one Bold icon:

```sh
npx expo export --platform android --source-maps --output-dir <scratch>/bundle-smoke
```

Pass when:
- the export finishes with no "Unable to resolve" error, and
- the source map lists `@solar-icons/react-native/dist/icons/broken/…mjs` and `…/bold/…mjs`, with **no** `dist/icons/style/` and no `dist/index.mjs`.

If it fails, apply the R5 fallback (`metro.config.js` with `resolver.unstable_conditionNames = ['import']`) and repeat Q1.

## Q2 — Static checks

```sh
npx tsc --noEmit
npx eslint .
```

Pass: 0 errors from each.

## Q3 — The barrel rule really fires (FR-003)

1. Create a throw-away file `src/__barrel_probe.ts` containing `import '@solar-icons/react-native/broken';`.
2. Run `npx eslint src/__barrel_probe.ts`.
   - Pass: one `no-restricted-imports` error that cites FR-003.
3. Change the line to `import '@solar-icons/react-native';` and run eslint again. Same error.
4. Delete the file.
5. Separately, check that an `import { HomeIcon } from '@solar-icons/react-native/broken/home'` placed in any file **other than** `Icon.tsx` errors (FR-001). Then remove it.

## Q4 — Tests

```sh
npx jest
```

Pass: 0 failures, and a passing count not lower than before. The suite now includes:
- `tests/unit/design-system/icon.test.tsx`: registry completeness, Bold only on the 5 tab names, stroke 1.75, colour and size passed through.
- `tests/integration/navigation/bottom-navigation.test.tsx`: active tab Bold, others Broken, coming-soon Broken, labels and selected state unchanged.
- `tests/unit/occasions/occasionTypes.test.ts`: the updated IconName expectations, including `newborn: 'userHeart'`.

The nine `jest.mock('lucide-react-native', …)` lines are gone.

## Q5 — Bundle after (SC-005)

```sh
npx expo export --platform android --source-maps --output-dir <scratch>/bundle-after
```

Pass when all of these hold:
- after `.hbc` bytes **<** before `.hbc` bytes
- `lucide-react-native` source-map entries = **0**
- Solar source-map entries ≤ 48
- no `dist/icons/style/` entry

Record the before and after bytes, the difference, and the lucide module count that disappeared, in tasks.md.

## Q6 — Code and dependency search (SC-001, SC-002, SC-003, SC-008)

Use the Grep tool:
- `@solar-icons/react-native` in `src/` matches **only** `src/design-system/Icon.tsx`.
- `lucide-react-native` matches nothing in `src/`, `tests/` or `package.json`.
- `README.md` contains "Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified." exactly.

## Q7 — Phone pass (SC-006, SC-007, FR-011)

Use a build of this branch on the owner's Android phone. Check 4 combinations:

| | Light | Dark |
|---|---|---|
| Arabic (RTL) | ☐ | ☐ |
| English (LTR) | ☐ | ☐ |

In each combination, check:
- **Tabs**: tap Home, Persons, Transactions and Occasions in turn. Only the active tab is filled. Settings stays dimmed and Broken. The label weight still marks the active tab.
- **Header actions**: the back arrow points right in Arabic and left in English. Close, edit, add person and the Home account button are all visible.
- **Rows**: chevrons point toward the reading end. All six occasion type icons appear, newborn as user-heart.
- **Buttons**: Save tick (#12), add plus, including the compact one (#29), call.
- **Status**: all five sync states and the deletion states; the cash-flow arrows at 15 px (#2, #3).
- **Form fields**: search, filter, date, person, occasion, notes, phone, relation.
- **Date picker**: the month and year buttons point the right way in both languages.

Compare each screen with the current build for layout, colour and text changes; there must be none.
Report every icon that reads less clearly than before, with a screenshot. Evidence goes outside the
repo (for example `D:/Android/nuqta-009-evidence/`).
