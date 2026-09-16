<!--
Sync Impact Report
Version change: [TEMPLATE] → 1.0.0 (initial ratification)
Modified principles: n/a (first concrete version)
Added principles:
  1. Spec-Driven Development
  2. Simplicity / YAGNI
  3. Domain Correctness First
  4. Security by Default
  5. Shared Design System
  6. Arabic/RTL as a First-Class Requirement
  7. Test Critical Behavior
  8. Clear Responsibility Boundaries
  9. Scope Discipline
  10. Agent Safety and Change Discipline
Added sections: Architecture Layering (Section 2), Development Workflow (Section 3), Governance
Removed sections: none (placeholders replaced)
Deferred / TODOs:
  - 2026-09-15, using today's date as placeholder ratification date pending confirmation.
This report is scratch material for review; remove before committing final constitution if desired.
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
flow: UI → feature hooks/use cases → repository/API layer → Supabase. TanStack Query owns remote
state; Zustand is only for transient UI/client state.

### IX. Scope Discipline
MVP scope MUST stay focused. The following are out of scope unless explicitly approved in a later
spec: custom backend, offline sync engine, Google Drive as primary storage, AI features, push
notifications, attachments, shared accounts, advanced analytics.

### X. Agent Safety and Change Discipline
Agents MUST read the constitution and relevant specs before substantial work. Changes MUST stay
scoped to the task; existing shared components MUST be reused rather than re-created; unrelated
refactors MUST be avoided. Agents MUST NEVER commit, push, merge, or create a PR unless explicitly
requested by the user.

## Architecture Layering

Layering MUST follow: UI (screens/components) → feature hooks/use cases → repository/API layer →
Supabase. TanStack Query is the single owner of remote/server state (fetching, caching,
mutations). Zustand is reserved for transient, client-only UI state (e.g. modal open state, form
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

## Governance

This constitution supersedes other informal practices for this project. Amendments require: a
documented rationale for the change, update of this file via the constitution workflow, and a
version bump per semantic versioning (MAJOR for backward-incompatible principle removals/
redefinitions, MINOR for new principles or materially expanded guidance, PATCH for clarifications
and wording fixes). All specs, plans, and implementations MUST verify compliance with this
constitution; unjustified complexity or scope expansion MUST be flagged during review.

**Version**: 1.0.0 | **Ratified**: 2026-09-15 | **Last Amended**: 2026-09-15
