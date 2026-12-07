<!--
Sync Impact Report
Version change: 1.0.0 → 1.1.0
Modified principles:
  10. Agent Safety and Change Discipline — expanded with an explicit, exhaustive Git write-operation
      list and an explicit statement that task/phase/test completion never implies Git write
      authorization (previously a single general sentence).
Added principles: none (no new Core Principle — MINOR bump is for materially expanded guidance,
  per Governance §versioning rule)
Added sections: Git Branching Convention (new section, after Development Workflow)
Removed sections: none
Deferred / TODOs: none
Previous Sync Impact Report (1.0.0, initial ratification) retained below for history:
  Version change: [TEMPLATE] → 1.0.0 (initial ratification)
  Added principles: 1. Spec-Driven Development, 2. Simplicity/YAGNI, 3. Domain Correctness First,
    4. Security by Default, 5. Shared Design System, 6. Arabic/RTL as a First-Class Requirement,
    7. Test Critical Behavior, 8. Clear Responsibility Boundaries, 9. Scope Discipline,
    10. Agent Safety and Change Discipline
  Added sections: Architecture Layering (Section 2), Development Workflow (Section 3), Governance
-->

# nuqta Constitution

## Core Principles

### I. Spec-Driven Development
Every feature MUST follow the flow: Spec → Clarify → Plan → Tasks → Analyze → Implement →
Verify/Converge. Implementation MUST NOT begin before spec, plan, and tasks are approved.
Requirements MUST NOT be invented during implementation — new needs discovered mid-build go back
through Clarify/Spec, not straight into code.

### II. Simplicity / YAGNI
Prefer the smallest architecture that safely satisfies approved requirements. Speculative
abstractions, premature optimization, and unnecessary dependencies MUST be avoided. Architecture
stays practical and feature-oriented rather than generalized for hypothetical future needs.

### III. Domain Correctness First
Transactions are the financial source of truth; balances MUST always be derived from transactions,
never stored as an independently-editable value. Financial calculations MUST be deterministic and
independently testable. Money MUST use precision-safe representation (e.g. integer minor units or
a decimal library) — unsafe floating-point arithmetic for money is prohibited.

### IV. Security by Default
Supabase Row Level Security (RLS) is mandatory for all user-owned data. Every user-owned record
MUST be scoped to the authenticated user. Authorization MUST be enforced at the database boundary,
not only in client code. Privileged/service-role credentials MUST NEVER be exposed in the mobile
client.

### V. Shared Design System
One purpose maps to one shared component — duplicate visual/component patterns MUST NOT be
created. Approved design tokens and shared components are the implementation source of truth, while files/design/DESIGN.md and the approved Component Showcase remain the visual source of truth.
Design-system changes MUST propagate consistently across the app rather than being patched locally.

### VI. Arabic/RTL as a First-Class Requirement
The app is Arabic-first and RTL-first, English-ready from the beginning. Screens MUST NOT contain
hardcoded user-facing text. Dates, numbers, and currency MUST be locale-aware.

### VII. Test Critical Behavior
Tests are mandatory for financial calculations, transaction direction semantics, domain rules, and
validation. Important forms and mutation flows require component/integration tests. Visual
implementation details MUST NOT be over-tested (no brittle snapshot/pixel-level tests of styling).

### VIII. Clear Responsibility Boundaries
Business logic MUST NOT live in UI components. Screens MUST NOT contain database logic. Preferred
flow: UI → feature hooks/use cases → repository/API layer → Supabase. For offline-first entities
the repository reads and writes the per-account local store, and only the synchronization and
authentication layers talk to Supabase. TanStack Query owns the query and mutation lifecycle
(loading, caching, invalidation); Zustand is only for transient UI/client state.

### IX. Scope Discipline
MVP scope MUST stay focused. The following are out of scope unless explicitly approved in a later
spec: custom backend, Google Drive as primary storage, AI features, push notifications,
attachments, shared accounts, advanced analytics. Offline-first local storage and synchronization
are approved by spec 004-offline-first in exactly that scope: a per-account on-device store, a
durable outbox, and synchronization over the existing Supabase API under RLS, for one active
device per account. Multi-device merging, background synchronization, and extending
synchronization to new entities each require approval in their own spec.

### X. Agent Safety and Change Discipline
Agents MUST read the constitution and relevant specs before substantial work. Changes MUST stay
scoped to the task; existing shared components MUST be reused rather than re-created; unrelated
refactors MUST be avoided.

Agents MUST NOT perform any Git write operation unless the user explicitly requests that exact
operation. Permitted at any time (read-only, no repository mutation): `git status`, `git diff`
(including `--stat`), `git log`, `git branch` (listing), and other inspection/metadata commands.

Requires explicit per-instance user request — this list is illustrative, not exhaustive, and any
command that mutates the working tree, index, history, refs, or remote state is covered even if
not named here: `git add`, `git commit` (including `--amend`), `git push` (including `--force` /
`--force-with-lease`), `git pull`, `git merge`, `git rebase`, `git cherry-pick`, `git revert`,
`git reset`, `git stash`, `git clean`, `git tag`, creating/switching/renaming/deleting branches,
and creating or merging pull requests.

Completing a task, finishing a phase, passing tests, finishing a feature, or receiving a
`/speckit-implement` invocation MUST NOT be interpreted as authorization to stage, commit, push,
merge, rebase, or otherwise manipulate branches or history — authorization is scoped to the exact
operation requested, never implied by task/workflow completion.

Exception (feature branch): when the user starts a new Spec Kit feature by invoking `/speckit-specify`, the agent
MAY create and switch to that feature's branch `feature/<NNN>-<slug>` (via the git extension's
before_specify hook, naming per `.specify/extensions/git/git-config.yml`). This covers only creating that
single feature branch; every other branch operation and Git write operation still requires an explicit
per-instance user request.

## Architecture Layering

Layering MUST follow: UI (screens/components) → feature hooks/use cases → repository layer →
local store (offline-first entities) or Supabase (other calls); a synchronization layer moves
local changes to Supabase. TanStack Query is the single owner of the query/mutation lifecycle
(fetching, caching, invalidation, mutations), whether the source is the local store or Supabase.
Zustand is reserved for transient, client-only UI state (e.g. modal open state, form
step) — it MUST NOT hold server data or duplicate what TanStack Query already owns. RLS policies
are the enforced authorization boundary; application code MUST NOT assume it is the only guard
against cross-user data access.

## Development Workflow

Feature work proceeds through the Spec Kit pipeline (Specify → Clarify → Plan → Tasks → Analyze →
Implement → Converge) per Principle I. Reviews and implementation MUST verify compliance with all
Core Principles, in particular Domain Correctness (III), Security (IV), and Responsibility
Boundaries (VIII), before a feature is considered done. Any deviation from a principle MUST be
called out explicitly and justified in the relevant spec or plan rather than silently absorbed
into code.

## Git Branching Convention

The default integration branch is `master`. It MUST NOT be renamed to `main`.

All branch names MUST use lowercase kebab-case: no spaces, no underscores, no personal names, and
no vague names (`new`, `changes`, `update`, `test-branch`, `temp`). A branch name MUST describe its
actual purpose. One purpose per branch — unrelated work MUST NOT be mixed into the same branch, and
prefixes MUST NOT be nested (e.g. `feature/auth/fix/login` is not allowed).

| Prefix | Use | Example |
|---|---|---|
| `feature/<NNN>-<name>` | Spec Kit feature work; `<NNN>-<name>` MUST match the feature's `specs/<NNN>-<name>/` directory | `feature/001-authentication` |
| `fix/<short-description>` | Normal bug fixes found during development or after integration (not production emergencies) | `fix/auth-session-expiry` |
| `hotfix/<short-description>` | Urgent production-critical fixes only — MUST NOT be used for ordinary development bugs | `hotfix/auth-login-crash` |
| `chore/<short-description>` | Tooling/dependency/config/repo maintenance with no product behavior change | `chore/update-dependencies` |
| `refactor/<short-description>` | Restructuring code with no intended behavior change | `refactor/auth-repository` |
| `docs/<short-description>` | Documentation-only changes | `docs/update-architecture` |
| `test/<short-description>` | Branches whose primary purpose is adding/improving tests | `test/auth-rls-coverage` |
| `spike/<short-description>` | Temporary investigation/experiment — MUST NOT be treated as production-ready unless explicitly converted into planned work | `spike/offline-storage` |
| `release/<version>` | Release branches — created only when explicitly requested, never proactively | `release/1.0.0` |

**Branch lifecycle**: `master` is the stable integration baseline; new work starts from the latest
appropriate `master` state unless explicitly decided otherwise. Every Spec Kit feature gets its own
`feature/<NNN>-<name>` branch matching its `specs/<NNN>-<name>/` directory (e.g.
`specs/001-authentication/` → `feature/001-authentication`).

**Spec Kit / Git separation**: Git branch state and the active Spec Kit feature context are
separate concerns. Switching Git branches MUST NOT be assumed to change the active Spec Kit
feature. `.specify/feature.json` is the feature-context source for the current workflow and MUST
NOT be modified except as an explicit Spec Kit feature-context operation.

Creating, switching, renaming, or deleting a branch is a Git write operation and is governed by
Principle X (Agent Safety and Change Discipline) — it requires explicit per-instance user request,
except for the feature-branch exception defined in Principle X (creating `feature/<NNN>-<slug>` when
the user invokes `/speckit-specify`). Branch naming follows `.specify/extensions/git/git-config.yml`.

## Governance

This constitution supersedes other informal practices for this project. Amendments require: a
documented rationale for the change, update of this file via the constitution workflow, and a
version bump per semantic versioning (MAJOR for backward-incompatible principle removals/
redefinitions, MINOR for new principles or materially expanded guidance, PATCH for clarifications
and wording fixes). All specs, plans, and implementations MUST verify compliance with this
constitution; unjustified complexity or scope expansion MUST be flagged during review.

Amendment history:

- 1.2.0 (2026-10-28) — IX scoped approval of offline-first local storage and synchronization;
  VIII and Architecture Layering reworded for the per-account local store and sync layer; source
  spec 004-offline-first (governance-drafts.md §1–§4, ADR-022).

- 1.3.0 (2026-12-03) — X and Git Branching Convention: allow the agent to create the feature branch when
  the user invokes /speckit-specify; all other Git write operations unchanged.

**Version**: 1.3.0 | **Ratified**: 2026-09-15 | **Last Amended**: 2026-12-03
