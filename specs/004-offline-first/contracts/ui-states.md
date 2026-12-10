# Contract: UI States and Copy (004)

Visual design follows `files/design/DESIGN.md` and existing shared components; new visuals are
added to DESIGN.md in a documentation task first (003 T001a pattern). No Stitch export exists for
these states → the user approves the layout at review.

## App-wide sync indicator (`SyncStatusBar`, shared DS component, one instance under the tabs header)

> **Note (2026-12-09, spec 010-settings-screen, applies when 010 ships):** the indicator is no
> longer under the tabs header. It lives only in Settings, as a row under the header, and the
> `synced` state is shown (new copy, 010 FR-004c) instead of hidden. Every other state, copy key
> and action in this table is unchanged. See 010 FR-004–FR-004e.

| State | Condition | Copy key (`sync` namespace) | Action |
|---|---|---|---|
| synced | 0 pending, 0 blocked | — (hidden) | — |
| offline_pending | pending > 0, last failure `network`/`timeout` | `status.offlinePending` ("{{n}} تغييرات محفوظة على هذا الجهاز، وتُزامن أثناء فتح التطبيق والاتصال بالإنترنت") | opens `status.foregroundOnlyInfo` |
| waiting | pending > 0, retry scheduled (server) | `status.waiting` | opens `status.foregroundOnlyInfo` |
| syncing | op in flight | `status.syncing` | — |
| attention | blocked > 0 | `status.attention` ({{n}}) | opens Needs Attention |
| sign_in_required | `sync_paused_reason = auth_required` | `status.signInRequired` ("Sign in again to sync. Your changes stay on this device.") + detail `status.signInRequiredHelp` ("If this account can no longer sign in, you can keep using this data here, or remove it when you sign out.") | opens sign-in (same account → resume); detail shown on tap (RB-1b status) |
| deletion_pending | `sync_paused_reason = deletion_pending` | `deletion.pending` ("We're confirming your account deletion. Sync is paused; your data on this device is unchanged.") | Retry (status check; offline → `errors.needsConnection`) |
| account_deleted | `sync_paused_reason = account_deleted` | `deletion.localOnly` ("This account no longer exists. Your data is only on this device and won't sync.") | opens the keep/remove dialog |

Sync-pause states take priority over the pending states (the count is still shown). Local data
stays fully usable in all of them (ADR-026); none means the account is still valid (FR-017d).

**Foreground-only notice** (Clarification Q5, FR-010a): `status.foregroundOnlyInfo` — "Changes are
kept on this device and sync only while the app is open. Open the app when you are online to send
them." Shown when the pending indicator is tapped, and in the D2 sign-out dialog body.

Interpolate `n`, never `count` (cerebrum: plural resolver unverified on Hermes).
`accessibilityLiveRegion="polite"` + `accessibilityLabel` = same text.

## Record markers

Reuse `Badge` on `PersonRow` / `OccasionRow` and details headers: `marker.pending`,
`marker.blocked`. Markers do not repeat the foreground-only notice (FR-010a names the indicator and
the sign-out dialog). No change to row layout beyond the badge slot (if the row has none, DESIGN.md
documentation task decides placement — flagged for review).

## Needs Attention screen (`(app)/sync-issues.tsx`)

List of blocked records: record title/name, reason copy, actions:

| Reason | Copy key | Actions |
|---|---|---|
| validation | `reason.validation` | Edit (opens existing form with local values) · Discard |
| conflict (edit) | `reason.conflict` | shows "Your change" vs "Saved version" (field list; fields you changed = keys of the record's queued edits whose net value differs from the last confirmed value, highlighted) · Keep mine (applies only your changed fields on top of the current saved version; `conflict.keepMineHint`) · Use saved version (confirmation; shows the current server values) |
| conflict (delete/archive) | `reason.conflictArchive` | shows the saved version · Keep mine (delete it anyway) · Use saved version (keep the record, confirmation) |
| archived_remotely | `reason.archivedRemotely` | shows your change · Discard |
| not_found / forbidden / unknown_error | `reason.generic` | Retry · Discard |

Keep mine / Use saved version re-read the server first; offline or failed → inline
`errors.needsConnection`, nothing changes.

Discard always uses the shared `Dialog` destructive confirmation (`discard.title`, `discard.body`,
`discard.confirm`).

## User sign-out with unsynchronized changes (D2, FR-027)

`n` = `status().unsynchronized` (pending + in progress + blocked). A sign-out never removes local
data without the user's explicit choice (final planning decisions 2026-10-29).
`n = 0` → shared `Dialog` `signOut.title` / `signOut.chooseBody` ("Keep your data on this device,
or remove it? Everything is already synced."), buttons `cancel` (nothing changes) ·
`signOutKeep` (as below) · `signOutRemove` ("Remove from this device and sign out", destructive;
the explicit choice is the confirmation — nothing unsynchronized is lost) → removal sequence
(data-model §3) → Welcome.
`n > 0` → shared `Dialog`: `signOut.pendingTitle`, `signOut.pendingBody` ({{n}}; includes the
foreground-only sentence of `status.foregroundOnlyInfo`; if any are blocked also
`signOut.blockedNote` ({{b}}) "b need your attention and cannot sync until you resolve them"),
buttons:

| Button | Behavior |
|---|---|
| `syncNow` | offline → inline `errors.needsConnection`, dialog stays. Online → `syncUntilIdle()`, then re-count: `0` → the `n = 0` dialog above (never removes on its own); `> 0` → **the same dialog again with the new count** (never proceeds, never deletes). Repeats on every tap. |
| `cancel` | closes, nothing changes |
| `signOutKeep` | "Sign out and keep on this device" → `deactivateCurrentStore` (store inactive, nothing removed; removable later via "Remove saved data from another account") → Welcome with the locked-data notice |
| `signOutAnyway` (destructive) | second `Dialog` `signOut.confirmDelete` ({{n}}) → confirm: removal sequence (data-model §3) · cancel: back, nothing changes |

A sync pause never shows this dialog and never deletes (spec §Terms). With sync paused, `syncNow`
cannot confirm anything: it shows the pause reason and the dialog stays (sign-out can then only
proceed through `signOutKeep` or `signOutAnyway`).

## Guard states (`(app)/_layout.tsx` via `SessionCheckView` variants)

| State | Copy key | Action |
|---|---|---|
| initializing | `init.preparing` | — |
| init_failed (online) | `init.failed` | Retry |
| init_needs_connection (offline, never initialized) | `init.needsConnection` | Retry |
| upgrade_failed | `init.upgradeFailed` | Retry · Rebuild from server (only if no unsynchronized changes — pending, in progress or blocked; FR-032) |
There is no "locked" guard state any more (ADR-026): an expired/rejected session or an uncertain
deletion opens the main app with the indicator states above.

## Account deletion started on this device (FR-028–028e, ADR-025, ADR-026)

| State | Where | Copy key (`sync` namespace) | Action |
|---|---|---|---|
| deletion in progress | account screen, while `delete` is in flight | existing deletion pending UI (001) | — |
| deletion pending (uncertain) | indicator `deletion_pending`; app fully usable | `deletion.pending` | Retry |
| deletion confirmed | shared `Dialog` `deletion.confirmedTitle` / `deletion.confirmedBody` ("Your account no longer exists. Its data is still on this device and won't sync. Keeping it does not restore the account.") | buttons `deletion.keep` (closes; indicator `account_deleted`) · `deletion.remove` (destructive) → second `Dialog` `deletion.removeConfirm` → removal sequence → Welcome | — |
| deletion did not complete (trusted `not_completed` only) | Toast / account screen | `deletion.notCompleted` ("Your account was not deleted. Your data is unchanged and will sync.") | — |

The removal copy never claims the removal proves the server deletion. Removing affects only this
account's local data.

## Remove saved data from another account (FR-017e, ADR-026 amendment)

Entry point: the current account's screen (`(app)/account/index.tsx`), row
`otherData.title` ("Saved data from other accounts"), shown only if `listInactiveStores()` is
non-empty. Authenticated app only — not offered on Welcome (FR-017b: no account count before
authentication; confirmed 2026-10-29). IR-1 unverified candidates are never listed here.

| Element | Copy key (`sync` namespace) | Behavior |
|---|---|---|
| list item | `otherData.item` ("Saved data from another account — inactive since {{date}}") | one per inactive store; locale-formatted date only; no name, email, id, count of records or content |
| remove | `otherData.remove` | shared `Dialog` `otherData.confirmTitle` / `otherData.confirmBody` ("This removes that account's data from this device, including changes that were never synced. Your current account is not affected.") → confirm: `removeInactiveStore(userId)` · cancel: nothing changes |

The list never includes the current local account. Signing in with another account never shows a
keep/remove question.

## Welcome locked-data notice (FR-017b)

Shown on Welcome iff `hasLockedStores()` (inactive stores or IR-1 unverified candidates) and no
current local account is open.
Copy key `welcome.lockedDataNotice` in
the **`auth`** namespace (not `sync`; owned by T059):
ar "توجد بيانات محفوظة على هذا الجهاز. سجّل الدخول بالحساب نفسه لفتحها." / en "Saved data is on
this device. Sign in again with the same account to open it." Static informational text (existing
info-note style, DESIGN.md documentation task), no action, no account name/email/id, no count, no
record content; screen-reader label = same text. Hidden when the list is empty or a current local
account is open.

## Online-only action offline

Account deletion, sign-out "sync now" offline: inline error `errors.needsConnection`.

All keys exist in `ar` and `en` (parity test, SC-009). Namespaces: every key above is in `sync`
(T021) except `welcome.lockedDataNotice`, which is in `auth` (T059).
