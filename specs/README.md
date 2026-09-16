# specs/ — Spec-Driven Development Model

This directory holds the approved, shared product/business/architecture knowledge for **nuqta**.
Everything here is durable project truth, not scratch notes.

`/files` (sibling directory) holds reference material only — visual design source (`files/design/DESIGN.md`),
screenshots, prototypes, exports, external references, and research notes. Nothing in `/files` is
authoritative on its own except where a spec explicitly points to it (e.g. `files/design/DESIGN.md`
as the visual source of truth, per `specs/design-system.md`).

## The constitution governs everything

`.specify/memory/constitution.md` (v1.0.0) is the top-level authority. Every document in `/specs`,
every feature spec/plan/tasks, and all code MUST remain consistent with it. If a conflict is found,
the constitution wins and the inconsistent document must be corrected or flagged — never silently
worked around.

## Feature workflow

All feature work goes through the Spec Kit pipeline, in order:

```
Specify → Clarify → Plan → Tasks → Analyze → Implement → Converge
```

- **Specify** — define WHAT the feature does and WHY, as a `spec.md`.
- **Clarify** — resolve ambiguity in the spec before planning.
- **Plan** — define HOW the feature will be built (`plan.md`), consistent with `specs/architecture.md`.
- **Tasks** — break the plan into executable, dependency-ordered work items (`tasks.md`).
- **Analyze** — cross-check spec/plan/tasks for consistency and gaps before coding.
- **Implement** — execute the tasks.
- **Converge** — reconcile the actual codebase against spec/plan/tasks, closing any gap.

Each Spec Kit feature maps to a Git branch `feature/<NNN>-<feature-name>` matching its
`specs/<NNN>-<feature-name>/` directory. Full branch-naming convention and mandatory agent Git
write-action safety rules live in `.specify/memory/constitution.md` (Git Branching Convention;
Principle X) — not duplicated here.

## Global specs vs. feature specs

Documents directly under `/specs` (this directory) are **global** — they apply to every feature.
Feature-specific specs live directly under `specs/<###-feature-name>/` (e.g. `specs/001-authentication/`),
created via `/speckit-specify` when that feature's work begins, and MUST NOT contradict the global
specs or the constitution. If a feature genuinely needs to deviate, that deviation must be
explicit, justified, and — if it changes a principle — routed back through a constitution
amendment first.

## Division of responsibility

- **Specs** (`specs/*.md`, `specs/<feature>/spec.md`) define **WHAT** and **WHY**.
- **Plans** (`specs/<feature>/plan.md`) define **HOW**.
- **Tasks** (`specs/<feature>/tasks.md`) define the **executable work**.
- **Code** MUST NOT silently redefine approved behavior. If code needs to differ from spec/plan,
  the spec/plan is updated first (or the deviation is rejected).

## Planned Feature Order

1. Authentication
2. Persons
3. Occasions
4. Transactions
5. Balances
6. Dashboard
7. Settings

This order is a plan, not a hard lock — it can be adjusted, but dependencies below should be
respected.

## Feature Dependencies

- **Balances** depends on **Transactions** (balance is derived from transaction history — see
  `specs/domain-model.md`).
- **Dashboard** depends on **Persons**, **Occasions**, **Transactions**, and balance semantics
  (it aggregates/surfaces all of them).
- **Occasions** and **Transactions** link optionally (a transaction may exist without an
  Occasion — ADR-011, `specs/domain-model.md`).
- **Authentication** is foundational — Persons/Occasions/Transactions/Settings all assume an
  authenticated user exists.

## Documents in this directory

| File | Purpose |
|---|---|
| `product.md` | What nuqta is, for whom, and its MVP scope |
| `architecture.md` | Approved technical stack and layering |
| `domain-model.md` | Core domain entities, invariants, financial semantics |
| `data-model.md` | Conceptual data model (no SQL) |
| `design-system.md` | Bridge between approved visual design and implementation |
| `decisions.md` | Architecture/Product Decision Log (ADRs) |
| `security.md` | Security principles (no policies/SQL yet) |
| `localization.md` | Arabic/RTL/English localization approach |
| `testing-strategy.md` | What gets tested and how |
| `<###-feature-name>/` | Per-feature spec/plan/tasks artifacts (e.g. `001-authentication/`) |
