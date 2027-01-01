# Nuqta: instructions for Claude Code

Arabic-first Android app (Expo, React Native, TypeScript) that records money given and received at
occasions. Local-first: the data is in SQLite on the phone, with an optional Google Drive backup.
There is no server and no account. See `README.md` for setup and commands.

## Where the rules are

| File | Covers | Loaded |
|---|---|---|
| `.claude/rules/git.md` | Git safety, branches, commit and PR messages, no `Co-Authored-By` | always |
| `.claude/rules/security.md` | Secrets, user data, logs, Google access | always |
| `.claude/rules/architecture.md` | Layers, folders, state, TypeScript, when to write an ADR | with `src/` files |
| `.claude/rules/data.md` | Money, SQLite, migrations, backup and merge | with data files |
| `.claude/rules/ui.md` | Components, tokens, icons, Arabic/RTL, texts | with UI files |
| `.claude/rules/testing.md` | What to test, and how | with `tests/` and logic files |
| `.claude/rules/release.md` | Versions, OTA updates, native changes | with release and native files |

In these files, MUST and MUST NOT are mandatory; "Recommended" is a preference; "Needs confirmation"
is not settled, so ask before relying on it. Add a rule to the one file that covers its topic, not here.

## Which source wins

1. `.specify/memory/constitution.md` is the top authority. Read it before substantial work.
2. The specs are partly out of date. These still describe Supabase, sign-in, RLS or server sync, which
   constitution 2.0.0 removed: `architecture.md`, `security.md`, `testing-strategy.md`, `product.md`,
   `data-model.md`, specs 001–007 and 012, and the ADRs about them in `decisions.md` (ADR-002 is still
   marked Accepted). `DESIGN.md` and `design-system.md` still name Lucide icons. Where a spec disagrees
   with the constitution or the code, MUST NOT build from it: say so.
3. New features go through the Spec Kit flow (`/speckit-specify` and on; constitution, Principle I).

## Repository inspection: built-in tools only

- Use the built-in Read, Grep and Glob tools exclusively for reading files, searching text,
  listing files and counting lines.
- Do not use Bash commands containing `cd`, `grep`, `head`, `tail`, `wc`, `cat`, `sed`, `echo`,
  `ls`, pipes or semicolon chaining for inspection.
- The working directory is already the project root — no `cd` needed.
- Exception: running the Spec Kit scripts under `.specify/scripts/` (e.g. `create-new-feature.ps1`) and
  `specify` CLI commands is allowed through Bash.
- Do not modify permission settings or weaken security protections to work around prompts.

## OpenWolf

@.wolf/OPENWOLF.md

This project uses OpenWolf for context management. Read and follow .wolf/OPENWOLF.md every session.
Check .wolf/cerebrum.md before generating code. Check .wolf/anatomy.md before reading files.

Only `OPENWOLF.md` is in Git; the other `.wolf/` files are local to one machine. Where they are
missing (a fresh clone, a cloud session), skip the steps that need them and say so once.
