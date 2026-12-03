# Governance Drafts for 004 (approved text — APPLIED 2026-10-28)

> **Applied 2026-10-28 by user authorization (tasks T001–T003)**: §1–§4 →
> `.specify/memory/constitution.md` 1.2.0; §5 → `specs/decisions.md` (ADR-004/005 status,
> ADR-022/023/024); §6 → `specs/architecture.md`, `specs/security.md`,
> `specs/testing-strategy.md`. The text below is kept as the approved source.

Approved by the user 2026-10-28 (spec Clarifications, D6 → A) **as text only**. Two items were
revised afterwards — §5 ADR-022 (rev. 2) and the `specs/architecture.md` item of §6 (incl. the two
AsyncStorage keys `nuqta.pendingStoreRemoval` and `nuqta.lockedStores`) — and their revised text
was **re-approved by the user 2026-10-28 as draft content only**. Every section is now approved
text; **none is applied**. Applying any of it (tasks T001–T003) requires a separate explicit
authorization. Applying any of it (tasks T001–T003) requires a separate
explicit authorization. Line numbers refer to
`.specify/memory/constitution.md` 1.1.0.

## 1. Constitution — Principle IX (lines 69–71)

Current:

> MVP scope MUST stay focused. The following are out of scope unless explicitly approved in a later
> spec: custom backend, offline sync engine, Google Drive as primary storage, AI features, push
> notifications, attachments, shared accounts, advanced analytics.

Replacement:

> MVP scope MUST stay focused. The following are out of scope unless explicitly approved in a later
> spec: custom backend, Google Drive as primary storage, AI features, push notifications,
> attachments, shared accounts, advanced analytics. Offline-first local storage and synchronization
> are approved by spec 004-offline-first in exactly that scope: a per-account on-device store, a
> durable outbox, and synchronization over the existing Supabase API under RLS, for one active
> device per account. Multi-device merging, background synchronization, and extending
> synchronization to new entities each require approval in their own spec.

## 2. Constitution — Principle VIII (lines 65–66)

Current:

> Preferred flow: UI → feature hooks/use cases → repository/API layer → Supabase. TanStack Query
> owns remote state; Zustand is only for transient UI/client state.

Replacement:

> Preferred flow: UI → feature hooks/use cases → repository/API layer → Supabase. For offline-first
> entities the repository reads and writes the per-account local store, and only the
> synchronization and authentication layers talk to Supabase. TanStack Query owns the query and
> mutation lifecycle (loading, caching, invalidation); Zustand is only for transient UI/client
> state.

## 3. Constitution — Architecture Layering (lines 96–101)

Replacement of the first two sentences:

> Layering MUST follow: UI (screens/components) → feature hooks/use cases → repository layer →
> local store (offline-first entities) or Supabase (other calls); a synchronization layer moves
> local changes to Supabase. TanStack Query is the single owner of the query/mutation lifecycle
> (fetching, caching, invalidation, mutations), whether the source is the local store or Supabase.

Unchanged: the Zustand rule and "RLS policies are the enforced authorization boundary; application
code MUST NOT assume it is the only guard against cross-user data access."

## 4. Constitution — metadata

- Version 1.1.0 → **1.2.0** (MINOR: materially expanded guidance; no principle removed).
- Sync Impact Report: modified IX, VIII, Architecture Layering; reason spec 004; no removed
  sections; previous report retained.
- `Last Amended` = date of application.

## 5. `specs/decisions.md`

Per the log's rule (no silent edits; superseding adds a new ADR + status change):

- **ADR-004** — Status: `Superseded by ADR-022`. Body unchanged. Append to "Known gap": "Addressed
  by ADR-022 (client-generated ids + `last_op_id` reconciliation)."
- **ADR-005** — Status: `Accepted — amended by ADR-022` (local store is the read source for
  offline-first entities; TanStack Query keeps the lifecycle).
- **ADR-022 — Local-first storage and synchronization (spec 004)** —
  > ✅ **REVISED DRAFT rev. 2 — APPROVED AS DRAFT CONTENT 2026-10-28; APPLIED 2026-10-28 (T002).** Replaces the
  > version approved under Q2 (kept below for history). Format follows the existing ADR log
  > (Status / Context / Decision / Consequences).

  *Approved revised text* — applied verbatim by T002 only after separate authorization:

  ```markdown
  ### ADR-022 — Local-first storage and synchronization (spec 004)
  **Status**: Accepted. Supersedes ADR-004; amends ADR-005.

  **Context**: The app was online-only (ADR-004). Users need Persons and Occasions to work without
  a connection after a successful online sign-in and initialization, with changes saved locally at
  once and synchronized automatically. The lost-response gap recorded under ADR-004 (a saved
  record reported as a network error, retried into a duplicate) must be closed. Constitution IX
  allows this only through an approved spec (spec 004-offline-first).

  **Decision**:
  - **Local store**: one on-device database per account (ADR-023); the UI reads only the local
    store through the existing repositories; TanStack Query keeps the query/mutation lifecycle.
  - **Durable outbox**: every add/edit/archive is one local transaction that updates the record and
    appends an operation. Creates carry all fields; **edits carry only the fields that edit
    changed**; archives carry none. The local record is always the last server-confirmed copy with
    all queued operations applied in order (rebuilt in every transaction).
  - **Sync**: **foreground only** (app open, return to foreground, after a save, retry timer while
    open); no background synchronization. Per-record order (FIFO), one request in flight,
    temporary failures retried with backoff and no attempt limit; only unclassifiable failures may
    become blocked after repeated attempts. Nothing is ever discarded without the user's
    confirmation.
  - **Idempotency**: client-generated record ids, a per-operation `last_op_id` written on the row,
    and a server-incremented `version` (migration 0008) make every retry produce one effect.
  - **Conflicts (D1, single active device per account)**: a change based on an outdated server
    version is rejected by a version guard and blocked until the user chooses **Keep mine** or
    **Use saved version**; both re-read the server version first. **Keep mine** applies only the
    fields whose net local value differs from the last server-confirmed value — a field changed and
    changed back is excluded — on top of the re-read version; the local value wins on a same-field
    collision; the write stays version-guarded and the choice is repeatable; later queued edits
    keep only their own fields; an archive conflict re-sends the archive. **Use saved version**
    discards the record's queued changes and shows the re-read server values. A newer server
    version is never overwritten with stale data. No automatic or field-level merge UI.
  - **User sign-out (D2)**: counts all unsynchronized changes (pending, in progress, blocked); with
    any, offers Sync now / Cancel / Delete and sign out (second confirmation); after Sync now it
    proceeds only if every change is confirmed, otherwise asks again with the remaining count.
    Removal of an account's local data (sign-out, confirmed account deletion) is protected by a
    durable removal marker and completed on next start if interrupted.
  - **Session lock (D3)**: a session the server rejects — at app open or during sync — pauses
    synchronization and locks the account's local data behind sign-in as the same account; it never
    deletes local data or unsynchronized changes and is never treated as a user sign-out. After a
    restart, Welcome shows a generic notice that saved data exists on the device, without any
    account identity, account count or record content. A different account only opens its own
    store.
  - **No app-imposed offline-duration limit** (D5), subject to session security and server
    authorization.

  **Consequences**: Persons and Occasions work offline with exactly-once server effects and no
  silent data loss. Accepted limitations: foreground-only sync (changes wait until the next open);
  one active device per account (conflicts are resolved by the user); OS-level data protection only
  (ADR-024). Open item **RB-1** — the lifecycle of a locked store whose account was deleted on the
  server (including an interruption between confirmed account deletion and the removal marker) is
  deferred and **blocks the final release** until decided and tested. Multi-device merging,
  background sync and new synchronized entities each need their own approved spec.
  ```

  *Previously approved text (superseded by rev. 2; history only)*: Accepted.
  Per-account local store + durable outbox; per-record FIFO; idempotency via client-generated ids,
  `last_op_id`, server-incremented `version`; conflict policy D1 (blocked until Keep mine / Use
  saved version, server version revalidated before writing, never overwrite newer server data
  with stale data); single active device per account; foreground synchronization; D2 sign-out; D3
  paused sync on a rejected session. Supersedes ADR-004; amends ADR-005.
- **ADR-023 — `expo-sqlite` for the local store** — Accepted. `~57.0.4` (SDK 57 bundled version),
  one database file per account. Compatibility unverified until install (T005) and spike (T004).
- **ADR-024 — Local data protection at rest** — Accepted. OS-level protection (sandbox + device
  file-based encryption); local database excluded from cloud backup and device transfer; release
  builds verified non-debuggable; no app-level database encryption or new encryption dependency in
  this release. Session storage (AsyncStorage) unchanged; its limitations documented separately in
  `specs/security.md`.

## 6. Documentation

> ✅ **`specs/architecture.md` item REVISED and APPROVED AS DRAFT CONTENT 2026-10-28; APPLIED 2026-10-28 (T003)**
> (AsyncStorage allowance for exactly two keys). The `security.md` and `testing-strategy.md` items
> are unchanged and approved.

- `specs/architecture.md` — exact changes (applied by T003):
  1. **Approved stack**, replace the line `- AsyncStorage — local preferences only` with:
     ```markdown
     - AsyncStorage — local preferences, plus exactly two narrowly scoped device-state keys of the
       offline-first feature (ADR-022): `nuqta.pendingStoreRemoval` (crash-recovery marker for an
       in-progress removal of an account's local data) and `nuqta.lockedStores` (which accounts have
       locked local data, to show the generic Welcome notice). Both hold user-id lists only — never
       record data, payloads, or tokens — and are never rendered. Any other use needs a new ADR.
       (The Supabase client's own session storage is unchanged.)
     ```
  2. **Approved stack**, add after the `expo-crypto` line:
     ```markdown
     - `expo-sqlite` — the per-account local store of offline-first entities only (ADR-022, ADR-023)
     ```
  3. **Dependency direction**, replace the diagram with:
     ```text
     UI
      → feature hooks / use cases
      → repository layer
      → local store (offline-first entities)      sync layer → Supabase
        or Supabase (other calls)
     ```
  4. **Layer responsibilities**, Repository bullet: "the only layer that talks to Supabase" becomes
     "the only feature layer that reads/writes data: the local store for offline-first entities,
     Supabase for the rest; only the synchronization and authentication layers talk to Supabase
     for offline-first entities".
  5. **Rules**, replace `- TanStack Query owns remote state (fetching, caching, invalidation,
     mutation lifecycle).` with `- TanStack Query owns the query/mutation lifecycle (fetching,
     caching, invalidation), whether the source is the local store or Supabase.`
- `specs/security.md`: new "Local data on the device" section (ADR-024, per-account isolation,
  removal on sign-out/account deletion, backup exclusion, rooted-device limitation) and a
  "Session storage limitations" note (tokens in AsyncStorage, app-private, not hardware-backed,
  readable on a rooted device or a debuggable build; unchanged by 004).
- `specs/testing-strategy.md`: `node:sqlite` adapter and fault-injection fakes (testing-plan.md).
