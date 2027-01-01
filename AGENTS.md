<!-- openwolf:begin -->
# OpenWolf

@.wolf/OPENWOLF.md

This project uses OpenWolf for context management. Read and follow .wolf/OPENWOLF.md every session. Check .wolf/cerebrum.md before generating code. Check .wolf/anatomy.md before reading files.
<!-- openwolf:end -->

<!-- git-governance:begin -->
## Git Workflow & Safety

Branch naming convention and Git write-action safety rules are defined in
`.specify/memory/constitution.md` (Principle X — Agent Safety and Change Discipline; and the Git
Branching Convention section). Read them before any Git-related work.

Summary — full rules live in the constitution, not here:
- Default integration branch: `master`. Never renamed to `main`.
- Branch prefixes: `feature/<NNN>-<name>`, `fix/`, `hotfix/`, `chore/`, `refactor/`, `docs/`,
  `test/`, `spike/`, `release/<version>`.
- Read-only Git commands (`status`, `diff`, `log`, `branch` listing) are always allowed.
- Every Git write operation (add, commit, push, pull, merge, rebase, reset, stash, tag, branch
  create/switch/rename/delete, PR create/merge, and anything else that mutates repo state) requires
  the user's explicit request for that exact operation — never inferred from finishing a task,
  phase, test run, or `/speckit-implement`.
- Exception: when the user invokes `/speckit-specify` (new feature), the agent may create and switch to
  that feature's branch `feature/<NNN>-<slug>`.
- A commit message never has a `Co-Authored-By:` trailer, for any person, tool or model, and its
  subject is `Area: what changed`. Full rule: `.claude/rules/git.md`.
<!-- git-governance:end -->

## Folder structure

- `src/app/` — Expo Router screens (file names are the routes).
- `src/components/` — components used by more than one feature (Button, Card, BottomSheet, TransactionRow…).
- `src/features/<name>/` — everything used by a single feature: its components, hooks, forms, schemas.
- `src/content/` — content as data, no UI (`changelog.ts`: what each version brought).
- `src/theme/` — colours and design tokens (`palette.ts`, `tokens.ts`).
- `src/hooks/` — hooks shared by more than one feature.
- `src/services/` — data: `db/` (SQLite), repositories, `backup/`, `sheetImport/`, `diagnostics/`.
- `src/lib/` — plain helpers (money, dates, search, phone). `src/types/`, `src/i18n/`, `src/dev/` as named.
- When a feature's component starts being used by a second feature, move it to `src/components/`.

## Words beside an icon

Use `IconWords` (`src/components/IconWords.tsx`), never a bare `Text`, so that Arabic sits on the
icon's middle. See `specs/design-system.md`.
