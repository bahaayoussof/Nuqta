# Security, Privacy and Data-Loss Risk Assessment (004)

Scale: Likelihood (L) / Impact (I) = Low / Med / High, after mitigation. Owner = the plan section
or task that mitigates it.

## Data loss

| # | Risk | L | I | Mitigation | Residual |
|---|---|---|---|---|---|
| K1 | App killed mid-save leaves record without outbox op (change never syncs) | Low | High | One exclusive tx for record + op (R3); `synchronous=FULL`; durability tests | Hardware storage faults |
| K2 | Op removed before server effect confirmed | Low | High | Delete op only inside `confirm` tx after confirmed/proven response (FR-013) | — |
| K3 | Pull overwrites an unsynchronized local edit | Low | High | `applyPull` skips records with ops (R8); reconcile tests | — |
| K4 | Auth failure path wipes local data (today's `handleBackendError` behavior) | Med→Low | High | Change handler to pause (R11, D3); test A6 | User chooses D2 delete |
| K5 | Failed local migration destroys data | Low | High | Transactional steps; never drop outbox; fixture tests; rebuild only with empty outbox (FR-032) | Bug in a future migration's data step |
| K6 | Refresh-token reuse detection rejects a retried refresh → forced re-sign-in | Med | Low | D3 keeps data; user signs in again | Annoyance, no loss |
| K7 | User discards by mistake | Low | Med | Two-step destructive confirmation; snapshot shown first | Explicit user choice |
| K8 | Device lost/broken with unsynced changes | Med | Med | Auto sync on every open/save; status visibility nudges connecting | Inherent to offline; documented |
| K9 | Sign-out deletes unsynchronized changes (or any local data without an explicit choice) | Low | Med | Count includes pending + in-flight + blocked; Sync now proceeds only when all confirmed, else dialog again; **Sign out and keep** preserves the store inactive at every count; zero count asks keep/remove (no silent removal); Delete needs second confirmation (FR-027, D2 revised, final planning decisions 2026-10-29) | Explicit choice; planning-level only |
| K18 | Device-state keys lost/corrupt → account stores undiscoverable (IR-1) | Low | Med | Files never opened under another account and never deleted; reachable again when their account signs in; planned read-only `expo-file-system` scan (T068 gated) → unverified candidates, never attributed by name, opened, synced, reassigned or deleted; ownership only via sign-in + `owner_user_id`; scan writes nothing (repeatable, crash-safe) | **Approach decided at planning level 2026-10-29**; API compatibility and runtime behavior unverified; unverified files stay non-removable in this release |
| K12 | A queued edit or repeated Keep mine replays stale untouched fields over newer server data | Low | High | Field-scoped update payloads + projection invariant (data-model §2); keep-mine regression tests | — |
| K13 | App killed between user sign-out steps → deleted changes resurrected or data left after sign-out | Low | Med | Durable removal marker completed at next start before any store opens (FR-027a); account deletion is recorded locally before the request and reconciled (ADR-025) | — (the former crash window after server deletion is closed by RB-1a) |
| K15 | Uncertain account-deletion outcome treated as success (sync stops for a live account) or as failure (a deleted account's queue resumes syncing) | Low | High | Only `200` / status `completed` prove deletion; only a trusted `not_completed` proves failure (same-account sign-in does not, 2026-11-02); everything else keeps `deletion_pending` (sync paused, data usable) (FR-028b–d); A12 tests | Status check unreachable for a long time → sync stays paused (no loss); planning-level only, unverified |
| K14 | Rejected session at app open routed through user sign-out removal | Low | High | A rejected session only pauses sync and never calls removal (spec §Terms, FR-017; T028/T037 tests) | Planning-level only, unverified |
| K17 | Removing an inactive store deletes or corrupts the current account's store, session or queue | Low | High | `removeInactiveStore` refuses the current account; removal skips the session sign-out and never changes `nuqta.activeLocalAccount`; per-account files; A13 #4–#5 | Planning-level only, unverified |
| K16 | A paused or deleted account's queue sent with another account's session | Low | High | Sync gate requires the current local account + its own server-accepted session; account switch makes the old store inactive; no reassignment mechanism (FR-017a, ADR-026); A6, A12 #10 | Planning-level only, unverified |
| K10 | Second device edits silently overwritten | Low | High | Version guard (G4/G5) + D1 prompt | Users ignoring prompts |
| K11 | Blocked op never resolved → change stays only on device | Med | Med | Persistent "needs attention" indicator; sign-out warns with count | User inaction |

## Security / privacy

| # | Risk | L | I | Mitigation | Residual |
|---|---|---|---|---|---|
| S1 | Account B reads account A's local data on a shared device | Low | High | Per-account file; `owner_user_id` check at open; store handle bound to the current local account; another account's sign-in makes A's store inactive; D2 removes on the user's explicit sign-out choice; test A7 | An inactive store stays until its owner signs in or signs out (not readable under another account) |
| S2 | Local DB extracted from device (root, ADB backup, cloud backup, device transfer) | Low–Med | High | App-private storage + OS file-based encryption (D4 = A); DB excluded from Auto Backup and device transfer (FR-029a); release builds verified non-debuggable (FR-029b) | **Accepted**: rooted/compromised device can read the DB in plaintext (no app-level encryption this release) |
| S3 | Tampered local data or op payloads pushed to server | Low | Med | RLS + check constraints on every sync request (FR-030); client never sets `user_id`; `version` set by trigger | Owner can only harm own data |
| S4 | Client-supplied ids used to probe/overwrite other users' rows | Low | High | Insert of an existing foreign id fails (`23505` or RLS), never updates; G8 | — |
| S5 | Personal data in logs / sync log | Low | Med | Sync log stores categories + ids only; no field values; dev logs same (FR-036) | — |
| S6 | Local access to the current account's data after session rejection, revocation (e.g. password change) or remote account deletion | Med | Med | Server rejects sync → sync paused (D3/ADR-026); the app states that local use does not mean the account is valid (FR-017d); per-account isolation and the sync gate prevent syncing under another identity (FR-017a) | **Accepted trade-off (user decision 2026-10-29, ADR-026 amendment)**: data is not locked; anyone who can open the app on an unlocked device can use it. The device lock screen is the accepted **primary** protection, not a complete one (no lock screen, or an unlocked device in another person's hands, exposes the data). No app-level local lock or authentication prompt. Accepted at planning level — **not a verified control** |
| S7 | Session token storage (AsyncStorage, not hardware-backed) | existing | Med | Unchanged by user decision (D4); app-private; documented separately in `specs/security.md` (governance draft §6) | **Accepted**: readable on a rooted device or debuggable build; a stolen refresh token gives server access to all of the account's data, independent of local DB protection |
| S9 | Data of an account deleted elsewhere stays on the device indefinitely | Low | Med | Usable with sync paused, isolated per account; status copy explains keep/remove options (`status.signInRequiredHelp`); removable by D2 (Delete and sign out) or, once inactive, by FR-017e | **RB-1b — planning requirements defined; blocks final release until implemented and verified** (A12 #9, F15); the deletion record does not cover remote deletions |
| S13 | Kept data of a confirmed-deleted account stays on a shared device | Low | Med | Only on the user's explicit Keep choice; removal offered with confirmation; never synced (FR-028) | User choice; once inactive it is removable by FR-017e (OQ-2 resolved at planning level) |
| S14 | Inactive-data removal misused: someone deletes another account's unsynchronized local changes, or the removal list reveals who used the device | Low | Med | Explicit confirmation that warns about unsynchronized changes; entries labelled only by date (no identity, no content, not on Welcome); scoped to the selected inactive store (FR-017e) | Whoever can open the app can remove inactive data (same device-access assumption as S6); planning-level only |
| S11 | Deletion status endpoint used as an oracle for other users' deletions, or deletion record leaks personal data | Low | Med | Status needs the device's 256-bit secret (only its SHA-256 is stored); wrong secret and unknown id return the same `unknown`; row holds no email/name and its user id is nulled on deletion; table has RLS with no policies and no client privileges (G11, G15) | — |
| S12 | `request_id` reused to delete or probe another account | Low | High | `delete` requires the caller's JWT and binds the row to that user; foreign or completed `request_id` → `409` (G14) | — |
| S10 | Welcome notice reveals who used the device | Low | Med | Notice text is generic: no name, email, id, account count or record content (FR-017b); the inactive-store list (`{ userId, inactiveSince }`) and current-account key live in app-private storage; ids are never rendered; the removal screen shows dates only and is not on Welcome | — |
| S8 | Service-role or admin path introduced | — | High | None added; PostgREST + RLS only | — |

## Product constraints that carry risk (need explicit approval)

All approved by the user 2026-10-28 (spec §Clarifications):

- **Single active device** (D1): conflicts detected, not merged; frequent two-device users will see
  prompts. Keep mine applies only locally changed fields (Q4).
- **No app-level encryption** (D4 = A).
- **Unlimited offline duration** (D5) extends the window in S6; a server-side rejection only
  pauses sync — local access continues (ADR-026, superseding the Q3 lock).
- **Kept data after confirmed deletion** (ADR-026): local-only, user's choice (S13); once inactive,
  removable by FR-017e (S14).
- **Local access on an unlocked device** (ADR-026 amendment): accepted trade-off, device lock screen
  as primary protection (S6).
- **Foreground-only sync** (Q5): changes made just before closing the app wait until the next open
  — raises K8 (device lost before next open). Mitigation: indicator + `foregroundOnlyInfo` copy.

## Recovery procedures (operator / support)

See [quickstart.md](quickstart.md) §Recovery: reading the sync log on a debug build (ids +
categories only), forcing a re-pull, resolving a stuck blocked op, and what "rebuild from server"
does.
