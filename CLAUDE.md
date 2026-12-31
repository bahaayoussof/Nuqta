# OpenWolf

@.wolf/OPENWOLF.md

This project uses OpenWolf for context management. Read and follow .wolf/OPENWOLF.md every session. Check .wolf/cerebrum.md before generating code. Check .wolf/anatomy.md before reading files.

## Development Workflow Rules

### Repository inspection: built-in tools only
- Use the built-in Read, Grep and Glob tools exclusively for reading files, searching text,
  listing files and counting lines.
- Do not use Bash commands containing `cd`, `grep`, `head`, `tail`, `wc`, `cat`, `sed`, `echo`,
  `ls`, pipes or semicolon chaining for inspection.
- The working directory is already the project root — no `cd` needed.
- Exception: running the Spec Kit scripts under `.specify/scripts/` (e.g. `create-new-feature.ps1`) and
  `specify` CLI commands is allowed through Bash.
- Do not modify permission settings or weaken security protections to work around prompts.

## Words beside an icon

Use `IconWords` (`src/components/IconWords.tsx`), never a bare `Text`, so that Arabic sits on the
icon's middle. See `specs/design-system.md`.

<!-- git-governance:begin -->
## Git Workflow & Safety

Branch naming convention and Git write-action safety rules are defined in
`.specify/memory/constitution.md` (Principle X — Agent Safety and Change Discipline; and the Git
Branching Convention section). Read them before any Git-related work.

Summary — full rules live in the constitution, not here:
- Default integration branch: `master`. Never renamed to `main`.
- Branch prefixes: `feature/<NNN>-<name>`, `fix/`, `hotfix/`, `chore/`, `refactor/`, `docs/`,
  `test/`, `spike/`, `release/<version>`.
- Exception: when I invoke `/speckit-specify` (new feature), the agent may create and switch to that
  feature's branch `feature/<NNN>-<slug>` (naming per `.specify/extensions/git/git-config.yml`).
  All other Git write operations still need my explicit request. Full wording: constitution Principle X.
- Read-only Git commands (`status`, `diff`, `log`, `branch` listing) are always allowed.
- Every Git write operation (add, commit, push, pull, merge, rebase, reset, stash, tag, branch
  create/switch/rename/delete, PR create/merge, and anything else that mutates repo state) requires
  the user's explicit request for that exact operation — never inferred from finishing a task,
  phase, test run, or `/speckit-implement`.
<!-- git-governance:end -->
