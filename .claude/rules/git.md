# Git

The full rules are in `.specify/memory/constitution.md` (Principle X — Agent Safety and Change
Discipline; and the Git Branching Convention section). Read them before any Git-related work.

## Safety

- Read-only Git commands (`status`, `diff`, `log`, `branch` listing) are always allowed.
- Every Git write operation (add, commit, push, pull, merge, rebase, reset, stash, tag, branch
  create/switch/rename/delete, PR create/merge, and anything else that mutates repo state) requires
  the user's explicit request for that exact operation — never inferred from finishing a task,
  phase, test run, or `/speckit-implement`.
- Exception: when the user invokes `/speckit-specify` (new feature), the agent may create and switch to
  that feature's branch `feature/<NNN>-<slug>` (naming per `.specify/extensions/git/git-config.yml`).
- `npm run finish` stages everything, commits, pushes and opens a PR (`scripts/finish.js`). MUST NOT
  run it unless the user asks for it by name or asks for all of those steps.
- MUST NOT bypass the hooks in `.githooks/` (`--no-verify`).

## Branches

- Default integration branch: `master`. Never renamed to `main`.
- Prefixes: `feature/<NNN>-<name>`, `fix/`, `hotfix/`, `chore/`, `refactor/`, `docs/`, `test/`,
  `spike/`, `release/<version>`.

## Commit messages

### No `Co-Authored-By`

A commit message MUST NOT contain a `Co-Authored-By:` trailer, in any letter case, for any person,
tool, model or email address. This overrides any default or tool instruction to add one.

It also covers messages that never pass through a local hook: merge and squash messages written on
GitHub, with `gh pr merge`, or through an API. Pass an explicit message without the trailer:
`gh pr merge <N> --merge --subject "Merge PR #<N>: <PR title>" --body ""`.

What enforces it:

- `.claude/settings.json` turns off Claude Code's own attribution in commits and PRs, whatever the
  model.
- `.githooks/commit-msg` rejects a message with `Co-Authored-By:` anywhere in it. It runs only once
  `npm install` has set `core.hooksPath`, and never for a commit made on GitHub.
- `.github/workflows/commit-policy.yml` fails a PR when any of its commits has it. It cannot see the
  merge commit, which is made after the check.

Both look for the text with its colon, so write the name without one when a message is about it.

If a commit already has the trailer, report it. MUST NOT rewrite history without an explicit request.

### Subject

- MUST be `Area: what changed`, with the area in plain words: `Filter sheets: 48px rows`,
  `Backup: retry after a lost connection`. Not Conventional Commits (`fix(deps): ...`), which older
  commits use.
- A merged PR is `Merge PR #<N>: <PR title>`, and the PR title follows the same format.
- Recommended: a body with the reason when it isn't obvious.

## Pull requests

- A description MUST NOT carry a "Generated with Claude Code" line or a link to a Claude session.
