---
name: "release-closeout"
description: "Guide the end-of-release workflow for Nuqta: Git preflight, review and approval, merge into the integration branch, post-merge verification, and release closure. Every Git write requires explicit per-action approval."
argument-hint: "Optional: release branch name, or the phase to resume from (e.g. 'phase 4')"
user-invocable: true
disable-model-invocation: true
---

## User Input

```text
$ARGUMENTS
```

You **MUST** consider the user input before proceeding (if not empty). It may name the release
branch or a phase to resume from. Even when resuming, re-run the cheap read-only checks of the
earlier phases to confirm their state before continuing.

## Governing rules (read first)

- `CLAUDE.md` and `.specify/memory/constitution.md` (Principle X — Agent Safety and Change
  Discipline; Git Branching Convention) override anything in this skill when stricter.
- Every Git write (add, commit, push, pull, merge, rebase, reset, stash, tag, branch
  create/switch/rename/delete, PR create/merge, anything that mutates repo state) needs the user's
  explicit approval **for that exact operation**. Approval of one operation never covers another.
  Finishing a phase, a passing test run, or invoking this skill is NOT approval.
- Never discard, reset, stash, checkout over, or overwrite user changes. Never force-push. Never
  rewrite history. Never delete branches unless separately asked.
- Never modify application code (`src/`, `app/`, `supabase/`, `tests/`, config) in this workflow.
  Failures are reported, not fixed.
- Never claim a check passed unless it actually ran in this session and passed. Quote real output.
- If any phase is blocked, STOP and report the blocker with the next action the user can take.
- Repository inspection uses the built-in Read/Grep/Glob tools. Bash is for `git` and `npm`
  commands only — no `cd`, pipes, `;`/`&&` chaining, `grep`, `cat`, `head`, `tail`, `ls`, etc.
- Session context: read the first `## 🚀` section of `.wolf/STATUS.md` (Grep/offset — never the
  whole file) to learn the active release, its spec directory, and documented baseline issues.
- Keep every report concise: tables and short bullets, no essays.

## Phase detection (resumability)

Before Phase 1, determine which phases are already done, and skip work that is already complete:

| Signal | Meaning |
|---|---|
| Release commits not on target (`git log <target>..<release>` non-empty) | Phase 3 not done |
| `git merge-base --is-ancestor <release> <target>` succeeds | Merge done → start at Phase 4 |
| `MERGE_HEAD` exists (`git rev-parse -q --verify MERGE_HEAD`) | Merge in progress / conflicted → resume Phase 3 conflict handling |
| STATUS.md / tasks record merge commit + verification results | Phase 4 done → Phase 5 |
| STATUS.md marks release closed with merge commit recorded | Workflow complete → report and stop |

State the detected starting phase and why before proceeding.

## Phase 1 — Git preflight (read-only)

1. **Branches**
   - Current branch: `git branch --show-current`.
   - Target integration branch: check which exists — `git rev-parse --verify --quiet master` and
     `git rev-parse --verify --quiet main`; also `git symbolic-ref refs/remotes/origin/HEAD` if a
     remote exists. The constitution says `master`, but **inspect, don't assume**. If both or
     neither exist, ask the user.
   - Release branch: the current branch unless the user named one. If the current branch IS the
     target, ask which branch to close out.
2. **Working tree**: `git status --porcelain=v1 --branch`, `git diff --stat`,
   `git diff --cached --stat`. Classify each path as staged / unstaged / untracked, and as
   release-related vs unrelated.
3. **Committed?** Decide whether the release work is already committed (`git log -n 10 --oneline`,
   compare against the release task list) or still sits in the working tree. If uncommitted
   release work exists, report it — committing it is a separate approval, not part of the merge.
4. **Divergence**
   - `git rev-list --left-right --count <target>...<release>` (behind/ahead).
   - `git merge-base <target> <release>`.
   - Fast-forward possible? `git merge-base --is-ancestor <target> <release>` — exit 0 means the
     target is an ancestor of the release branch (behind count 0) and no merge commit is needed.
     Non-zero means the branches have **diverged**.
   - Remote state: `git remote -v`; if a remote exists, compare against the last-known
     `origin/<target>` (do NOT fetch yet — fetching is offered in Phase 3).
5. **Changes to merge**
   - `git log --oneline <target>..<release>`
   - `git diff --stat <target>...<release>`
   - Note migrations (`supabase/migrations/`), dependency changes (`package.json`,
     lockfile), native/config changes (`app.json`, `plugins/`, `android/`), and docs.
6. **Conflict prediction** (no repo mutation): run
   `git merge-tree --write-tree --name-only <target> <release>`. Non-zero exit or listed conflict
   paths ⇒ predicted conflicts. If the Git version lacks `--write-tree`, say so and fall back to
   listing files changed on both sides since the merge base
   (`git diff --name-only <base> <target>` vs `git diff --name-only <base> <release>`).

If anything cannot be determined, mark it "unknown" with the reason — never guess.

## Phase 2 — Review and approval

Present this report:

```markdown
## Release close-out — preflight
| Item | Value |
|---|---|
| Release branch | … (HEAD <sha>) |
| Target branch | … (HEAD <sha>) |
| Ahead / behind | N ahead, M behind |
| Fast-forward possible | yes / no (diverged) |
| Working tree | clean / X staged, Y unstaged, Z untracked (list) |
| Release committed | yes / no / partial |
| Predicted conflicts | none / paths |

### Commits to merge
- <sha> <subject>

### Notable changes
- migrations / deps / native config / docs

### Risks
- uncommitted work, target divergence, conflicts, unpushed state, open release tasks

### Recommended strategy
- (see rules below)
```

**Merge strategy rules:**
- Target is an ancestor of the release branch AND no conflicts predicted ⇒ recommend
  `git merge --ff-only <release>` on <target>. No merge commit, no history rewrite.
- Never default to `--no-ff` when a fast-forward is possible. Use `--no-ff` only if the user
  explicitly asks for a merge commit.
- Branches have **diverged** (target has commits the release branch lacks) ⇒ do NOT recommend a
  strategy yet. STOP and explain: the target-only commits (`git log --oneline <release>..<target>`),
  what they touch, and predicted conflicts. List the options neutrally (e.g. a merge commit on the
  target, or the user updating the release branch first) and let the user choose. Each option is
  its own approval.

Blockers that prevent offering a merge (report them, ask how to proceed):
- Uncommitted changes that would be carried into or clobbered by switching to the target.
- Uncommitted release work not yet committed (offer: user commits it, or approves a specific
  commit you prepare — that commit is its own approval).
- Open, unticked release tasks the user hasn't accepted as known limitations.

**STOP.** Ask the user explicitly to approve: (a) the merge strategy, and (b) separately, whether to
fetch first. Do not proceed without a clear "yes" for the merge.

## Phase 3 — Merge (only after explicit approval)

1. If the user approved fetching: `git fetch <remote>`. Re-check divergence against
   `<remote>/<target>`. If the local target is behind the remote, report it and ask before pulling
   (a pull is its own approval). Never pull/rebase silently.
2. Re-run `git status --porcelain=v1`. If the tree is no longer safe (new changes appeared), STOP
   and report.
3. Switching to the target branch is a Git write — it is covered only if the user approved the
   merge plan that includes it; otherwise ask.
4. Re-check `git merge-base --is-ancestor <target> <release>` immediately before merging. Run the
   approved merge exactly — normally `git switch <target>` then `git merge --ff-only <release>`.
   If `--ff-only` refuses (the target moved), STOP and return to the divergence explanation in
   Phase 2; never fall back to another strategy on your own.
   Only if the user approved a merge commit: use the message they approved, or
   `Merge branch '<release>' into <target>`. See "Commit messages" below.
5. **Conflicts**: do NOT run `git merge --abort` or resolve anything silently. List conflicting
   paths (`git diff --name-only --diff-filter=U`), show each conflict hunk briefly, explain both
   sides, and propose a resolution. Ask before applying any resolution that is not purely
   mechanical; ask before aborting. Resolving conflicts is the only allowed edit to tracked files
   here, and only with approval.
6. Report the merge commit SHA: `git rev-parse HEAD`, `git log -n 3 --oneline --graph`.
7. **Do not push.** Pushing is offered at the end of Phase 5 as a separate approval.

## Phase 4 — Post-merge verification

1. Confirm containment: `git merge-base --is-ancestor <release-head-sha> <target>` succeeds and the
   release commits appear in `git log --oneline <target>`.
2. Run the project checks (from `package.json` / STATUS.md "Useful commands"), each as its own
   command, capturing real output:
   - `npm run typecheck`
   - `npm run lint`
   - `npm test`
   - `npm run test:integration` hits the live DEV Supabase project and may create data — run it
     only with explicit approval and only scoped as the release docs specify (e.g. `-t "<filter>"`,
     disposable users). DEV may be paused; restoring it needs user approval.
3. **Migrations**: list migrations in the release diff. Verify they are present and in order in
   `supabase/migrations/`. If the Supabase MCP is available and the user approves, read-only
   checks only (`list_migrations`, `get_advisors`). Never `apply_migration`, deploy, or modify
   remote state in this workflow.
4. **Release-critical behavior**: read the release spec's verification checklist
   (`specs/<NNN>-<name>/checklists/`, `quickstart.md`) and report which critical checks have
   recorded evidence vs. which need a device/manual run. Do not re-run device tests unless asked.
5. **Baseline comparison**: compare every failure/warning with known baseline issues documented in
   `.wolf/STATUS.md`, `.wolf/buglog.json`, and the release docs (e.g. pre-existing typecheck errors,
   known flaky tests). Classify each as **baseline (pre-existing)** or **new**.
6. Do not suppress, skip, retry-until-green, or fix failures. A flaky test retried must be reported
   as flaky with both results.

Report:

```markdown
## Post-merge verification — <target> @ <sha>
| Check | Command | Result | Notes |
|---|---|---|---|
| Containment | git merge-base --is-ancestor | PASS/FAIL | |
| Typecheck | npm run typecheck | PASS / N errors (baseline: …, new: …) | |
| Lint | npm run lint | | |
| Unit tests | npm test | X suites / Y passed / Z failed / S skipped | |
| Integration | npm run test:integration … | ran / not run (reason) | |
| Migrations | … | | |
| Critical behavior | checklist | evidence / manual needed | |
```

Any **new** failure ⇒ STOP; Phase 5 is blocked until the user decides (fix on a `fix/` branch,
accept as known limitation, or revert — each a separate decision).

## Phase 5 — Release closure

Only after verification passed (or the user explicitly accepted the remaining failures):

1. Review the release task list (`specs/<NNN>-<name>/tasks.md`) and checklists. Report any
   unticked tasks; don't tick tasks without recorded evidence.
2. Update documentation (docs only, no code):
   - `.wolf/STATUS.md`: mark the release quest done (move it under the done section, keep its
     history), record the merge commit SHA, target branch, date, and the Phase 4 results table;
     bump "Last updated". Do NOT write the next release's quest content beyond a one-line
     "Next: awaiting user decision" pointer.
   - Release closure notes in the spec directory only if the project already uses such a file;
     do not invent new doc types.
   - `.wolf/memory.md` one-line session summary, and `.wolf/cerebrum.md` / `.wolf/buglog.json` for
     any learnings or bugs found — per `.wolf/OPENWOLF.md`.
3. Preserve historical records: append, never rewrite or delete prior release entries.
4. Do not modify unrelated docs, do not create the next feature branch or spec, do not change
   `.specify/feature.json`.
5. Show the doc diff (`git diff --stat` plus a summary), then ask separately:
   - Commit the closure docs? (separate approval; show the full proposed message, e.g.
     `docs(status): close out <release> — merged into <target> @ <sha>`, per "Commit messages")
   - Push `<target>` to the remote? (separate approval; never `--force`)
   - Delete the release branch? (separate approval; only if asked — default is keep)

## Commit messages

Applies to any commit this workflow proposes (closure docs, an approved merge commit).

1. Check the repository instructions for a required format or attribution: `CLAUDE.md`,
   `.claude/rules/`, `.specify/memory/constitution.md`, `CONTRIBUTING.md` if present. If one of
   them specifies it, follow it exactly.
2. If none does (true as of this skill's creation), follow the established history
   (`git log -n 20 --format="%s%n%b"`): Conventional Commits `type(scope): subject`, lowercase
   imperative subject, optional body listing what changed and what was verified.
3. Do not invent attribution or trailer lines. If the history is inconsistent about a trailer
   (e.g. `Co-Authored-By` appears on some commits only), it is not a convention: leave it out
   unless the user asks for it.
4. Always show the complete message before committing; the user approves the exact text.

## Final summary

End with a short table: phase → status (done / skipped-already-done / blocked / awaiting approval),
merge SHA, verification headline, and the exact pending approvals, if any.
