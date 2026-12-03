# Testing Plan: Offline-First (004)

Runner: Jest (`jest-expo`, `npm test`) for mocked/local suites; Node Jest
(`npm run test:integration`) for live Supabase. RNTL stays deferred (ADR-020) — UI behavior is
proven on device (quickstart). Strategy rationale: [research.md](research.md) R15.

## Test infrastructure

| Piece | Purpose |
|---|---|
| `tests/helpers/nodeSqliteDb.ts` | Adapter: `node:sqlite` `DatabaseSync` → the 4-method DB interface (`execAsync`, `runAsync`, `getAllAsync`, `withExclusiveTransactionAsync`). Real SQL + transactions. Spike task proves it loads under Jest. |
| `tests/helpers/fakePersonsBackend.ts`, `fakeOccasionsBackend.ts` (extended) | Accept client `id`, `23505` on duplicate id, `version` bump, `last_op_id`, `.eq('version', n)` filter. |
| Request recorder in the fakes | Captures each update's column set, so tests assert field-scoped payloads |
| Fault injector in the fakes | `failNext('network' \| 'server_error' \| 'timeout' \| 'rate_limited' \| 'unauthorized')`, **`applyThenDrop()`** (server applies, client gets `status: 0`) — the lost-response case. |
| Crash simulation | Throw inside a transaction callback / close the DB between steps, reopen from the same file (temp dir) → "app killed" at every step boundary. |
| Clock | Jest fake timers for backoff; `seq` ordering never uses time. |

## Acceptance criteria → tests

| # | Acceptance criterion (user brief §5) | Test(s) | Level |
|---|---|---|---|
| A1 | Supported functionality works offline after initialization | `offline-crud.test.ts`: initialized store, backend `network` always → list/get/create/update/archive persons + occasions succeed locally; guard resolves `app` with stored session + initialized store, offline | local + mocked |
| A2 | Local changes persist immediately and survive restarts | `durability.test.ts`: write → close → reopen file → present + pending; kill inside `writeChange` tx → neither record nor op exists (atomic) | local |
| A3 | Pending changes sync automatically on reconnect (foreground only, Q5) | `sync-trigger.test.ts`: network down → timer probes every 10 s while foreground; backend up → queue drains within one probe; AppState `active` triggers run; **AppState `background` → timer cancelled, no request while backgrounded, ops still pending; next `active`/open → drained** | mocked |
| A4 | Retries cause no duplicate server effects | `idempotency.test.ts`: `applyThenDrop` for create, update, archive → retry → exactly 1 row / 1 version bump / archived once; live G1–G6 | mocked + live |
| A5 | Related operations execute in order | `ordering.test.ts`: create→update→archive same record, interleaved with another record; assert server request order per record; blocked head blocks only its record | mocked |
| A6 | Auth expiry does not lose local data or lock it (ADR-026) | `auth-expiry.test.ts`: 401 → refresh ok → retried; refresh rejected **during sync** → `sync_paused_reason = auth_required`, **local list/get/create/update/archive still succeed**, new ops queued, no request sent, indicator `sign_in_required`, `handleBackendError` no longer wipes; refresh rejected **at app open** → current local account's store opens without a session, sync paused, `removeAccountStore` never called; network error / `500` / `401` never set `deletion_pending` or `account_deleted`; same user signs in → resumes from first unconfirmed op (incl. ops made while paused); different user signs in → old store inactive, file byte-identical, its ops never sent with the new session | mocked |
| A7 | One account cannot access another's local data | `isolation.test.ts`: stores for A and B are different files; `openAccountStore(B)` on A's file → `owner_mismatch`; sync with B's session never reads A's outbox; live G8 | local + live |
| A8 | Sign-out and account switching are safe | `sign-out.test.ts`: count = pending + in_flight + blocked; **only blocked ops** → dialog shown (not silent delete); **0 → keep/remove dialog; file untouched until the explicit "Remove from this device and sign out"; Sign out and keep at 0 → store inactive, file byte-identical**; Cancel keeps all; **Sign out and keep → store inactive, file and ops byte-identical, never sent under another account, same account signs in → resumes sync**; Delete and sign out needs both confirmations; **Sync now leaving a blocked op → dialog again with remaining count, file intact**; **Sync now repeated 3× with temporary failures → dialog each time, nothing deleted**; Sync now offline → `needsConnection`, dialog stays; Sync now drains all → zero-count keep/remove dialog (no automatic removal); switch A→B→A shows correct data. `removal-interrupt.test.ts`: kill after each removal step 1–6 (data-model §3) → next start completes removal before any store opens, session signed out (user sign-out), confirmed-for-deletion ops never opened or sent; kill before marker → nothing deleted, still signed in | local + mocked |
| A9 | Server validation failures keep data + actionable feedback | `validation-block.test.ts`: `23514` → blocked `validation`, record keeps local values, other record syncs, a new edit's changed fields are merged into the blocked change (new values win) → retried → confirmed; discard restores snapshot | mocked |
| A10 | Interrupted initialization and migrations recover safely | `init-recovery.test.ts`: kill before/inside init tx → `initialized_at` null, retry completes, no partial list flagged complete; `migrations.test.ts`: fixture DB at every old `user_version` upgrades with data + outbox intact; failing step rolls back and reports `upgrade_failed` | local |
| A11 | Single-device constraint documented; violation has defined behavior | `conflict.test.ts`: server version bumped behind the client → blocked `conflict`; keep mine → server row re-read, **only locally changed fields applied** (local phone + server's newer notes), same-field collision → local wins, re-sent with re-read version → confirmed; **server bumped again between re-read and write → blocked `conflict` again, nothing overwritten, local change kept**; use saved → snapshot restored; server archived → `archived_remotely`, only discard; doc check: spec §D1 + in-app help copy key exists | mocked + doc |
| A12 | Account deletion started on this device is recoverable, never loses data, and never syncs a deleted account's queue (RB-1a, FR-028–028e, ADR-026) | `account-deletion.test.ts` (local store + fake `delete-account`): see "Account deletion" below | local + mocked + live |
| A13 | Inactive data of a previous account is isolated and removable only explicitly (FR-017e, OQ-2) | `inactive-removal.test.ts`: see "Inactive data (A13)" below | local + mocked |

## Inactive data (A13)

1. **Switch keeps data** — A current with pending + blocked ops; B signs in → no keep/remove
   question; A's file byte-identical; `nuqta.lockedStores` has `{ A, inactiveSince }`; B's lists,
   counts and sync never contain A's records or ops.
2. **Label is non-identifying** — removal screen data = `inactiveSince` dates only; rendered copy
   contains no id, email, name, record count or record field.
3. **Explicit removal** — remove A after confirmation → A's files and list entry gone; cancel →
   nothing changes.
4. **Scope** — `removeInactiveStore(B)` while B is current → refused; removing A leaves B's file,
   outbox, session and `nuqta.activeLocalAccount` byte-identical / unchanged.
5. **Crash-safe** — kill after each removal step 1–6 → next start completes A's removal before any
   store opens; B unaffected; A's data never shown or sent; repeated removal is a no-op.
6. **Deleted account's kept data** — A `account_deleted` + Keep, B signs in → A inactive → removable
   the same way; A's ops never sent at any point.
7. **Lost / corrupt device-state keys (IR-1)** — corrupt or missing `nuqta.lockedStores` and
   `nuqta.activeLocalAccount` → no store opened, listed for removal or deleted; A's file
   byte-identical; A signs in → `owner_user_id` matches → A's store opens and is registered again.
8. **Discovery scan (IR-1, T068 gated)** — directory with `nuqta-<A>.db` (+ `-wal`), `nuqta-<B>.db`
   (current), `nuqta-notauuid.db`, `other.db`, an id in `nuqta.pendingStoreRemoval` → candidates =
   {A} only; no file opened (open spy), read, written or deleted (byte-identical); no
   `nuqta.lockedStores` write; candidate never in the removal list or synced; Welcome notice shown
   with no id; B's data, session and queue unchanged.
9. **Name is not ownership (IR-1)** — `nuqta-<A>.db` whose `meta.owner_user_id` = C; A signs in →
   `owner_mismatch`, file untouched, nothing shown or synced under A; still not removable.
10. **Repeatable and crash-safe (IR-1)** — kill during the scan and run it twice → same candidates,
    no file or key changed. **Format** — `nuqta.lockedStores` unparseable, non-array, entry without
    `inactiveSince`, or duplicate ids → read without crash, no entry's file opened or deleted, an
    entry without `inactiveSince` is kept (date shown as unknown), not dropped.

## Coverage of the ADR-026 decisions (2026-10-29)

| # | Required test | Where |
|---|---|---|
| 1 | Local read/write offline | A1 |
| 2 | Expired session / `401` not treated as deletion | A6; A12 #2 |
| 3 | Confirmed deletion only via ADR-025 | A12 #1, #3–#5 |
| 4 | Local access after confirmed deletion | A12 #1, #8 (Keep) |
| 5 | Paused sync preserves pending changes | A6; A12 #2, #6 |
| 6 | Other-account sign-in without exposure or migration | A6 (different user); A12 #10; A13 #1 |
| 7 | Explicit removal of inactive data | A13 #3, #6 |
| 8 | Crash-safe cleanup and recovery | A8 `removal-interrupt`; A12 #7; A13 #5 |
| 9 | Inactive cleanup never touches the active account | A13 #4, #5 |
| 10 | Queues across sign-out, switching, deletion | A8; A12 #8, #10; A13 #1, #6 |
| 11 | Accepted risk: local access on an unlocked device | Documentation check only (spec §Limitations, security.md, risk S6) — **not** a verified control; quickstart F4/F13 observe the behavior |
| 12 | Local data never locked or auto-deleted (offline, expired/rejected session, uncertain status, confirmed deletion) | A1, A6, A12 #1–#2, #8 (Keep) |
| 13 | Sign out and keep preserves the store as inactive | A8 |
| 14 | No sign-out removes data without the explicit choice (incl. zero count, after Sync now) | A8 |
| 15 | IR-1 discovery never attributes, opens, syncs or deletes; repeatable (T068 gated) | A13 #7–#10 |
| 16 | `nuqta.lockedStores` `{ userId, inactiveSince }` migration / corruption / recovery | A13 #10 |

## Account deletion (A12)

Fake `delete-account` in `tests/helpers/fakeAuthBackend.ts`: holds `account_deletions` rows,
`delete`/`status` per backend-api §B5, plus `applyThenDrop` (deletes, returns `status: 0`),
`failNext('network' | 'timeout' | '500' | '401')`, `expireSession()`, `deleteElsewhere(userId)`.

1. **Lost response** — `applyThenDrop` on `delete` → `deletion_pending`: local reads/writes still
   work, engine sends nothing; online `status` → `completed` → `account_deleted`, keep/remove
   dialog shown; nothing removed before the user's choice.
2. **Never proof of deletion** — `delete` answers network / timeout / `401` / `500` / outage, and
   `status` answers `unknown` or fails → stays `deletion_pending`, data intact and usable,
   nothing deleted, no sync request sent.
3. **Expired session** — after `applyThenDrop`, `expireSession()`; `status` with anon key only →
   `completed` → `account_deleted`.
4. **Duplicate request** — `delete` twice with the same `request_id`: one deletion; second call
   `401`; `status` `completed`. Different `request_id`s for the same live account: each row bound
   to the caller.
5. **Unauthorized status** — wrong secret, random `request_id`, and another account's
   `request_id` with this device's secret → `unknown` each time; outcome of the other account
   never revealed.
6. **Confirmed not deleted** — server `deleteUser` fails → `status` `not_completed` → deletion
   fields cleared, sync resumes and sends all ops (incl. ones made while paused),
   `deletion.notCompleted` shown. A same-account sign-in while `deletion_pending` changes nothing:
   the pause, the request and the queue stay (user decision 2026-11-02).
7. **Crash points** — kill (close DB, drop in-memory state) after: the local deletion tx; the
   request; the `200`; the `account_deleted` tx; each removal step 1–6 after "Remove" → on next
   start the pause reason is unchanged (never silently back to syncing), the outcome is
   reconciled, and a started removal always ends fully removed; a crash before the local tx
   leaves everything unchanged.
8. **Unsynchronized changes never uploaded** — store with pending + blocked ops → deletion
   confirmed → zero sync requests after `beginAccountDeletion`; **Keep** → ops still present,
   still never sent (also after restart and after any other account signs in); **Remove** →
   second confirmation → ops gone with the store.
9. **Deleted elsewhere (RB-1b, documents current behavior)** — `deleteElsewhere(userId)` with no
   local request → session rejected → `auth_required`: data usable, sync paused, never deleted
   automatically; `status` is never called (no request exists); user sign-out (D2) can remove it.
10. **No reassignment / no anonymous data** — after `account_deleted` (kept) or `auth_required`,
    account B signs in → old store inactive, B's store empty of A's records, no A op ever sent
    with B's session; after "Remove", no store, marker or list entry for the account remains.
11. **Removal is not proof** — "Remove" on a confirmed-deleted store never calls `delete-account`
    and is only offered in `account_deleted`.

Live (gated, T065): backend-api G11–G17.

## Additional tests

- **Error classification** (`remote.test.ts`): table in `contracts/sync-protocol.md` §Error
  classification, one case per row.
- **Keep mine regressions** (`keep-mine.test.ts`, A11 extension): (1) **queued edits** — conflict
  on edit#1 (phone) with edit#2 (relationship) queued; server meanwhile changed notes; Keep mine →
  both sync; server ends with device phone + relationship + server notes; request payloads contain
  only `phone` and only `relationship`. (2) **repeated conflict** — Keep mine, server bumps notes
  again before the write, second conflict, Keep mine again → server notes from the second bump
  survive. (3) archive conflict — Keep mine archives at new version; Use saved discards archive and
  shows re-read values. (4) Keep mine / Use saved with re-read failing → nothing changes.
  (5) edit with no changed field → no op.
- **Field-scoped payload** (`accountStore.test.ts`): update payload = diff only; rebase after
  confirm/keep mine/use saved/discard = snapshot + all ops in order.
  (6) **edit-then-undo** — phone A→B then B→A queued, other device sets phone C and notes N;
  Keep mine → server phone stays C (excluded), no request carries `phone`; both phone ops deleted.
  (7) **undo mixed with other changes** — phone A→B, relationship R1→R2, phone B→A, then a later
  queued archive; Keep mine → only `relationship` sent, archive still sent afterwards in order,
  server phone = other device's value. (8) all queued fields net-unchanged → conflict resolved with
  no request, record `synced` = server row.
- **Reconciliation** (`reconcile.test.ts`): confirm with later unsynchronized ops keeps only the
  fields those ops touched (everything else from the server row);
  pull skips records with ops; pull updates others.
- **Backoff** (`backoff.test.ts`): 5 s/10 s network probe; 5 s·2ⁿ capped 5 min; `Retry-After`;
  **5xx 20× → still pending (never blocked)**; `unknown_error` 5× → blocked, op kept.
- **Sync log** (`sync-log.test.ts`): every outcome appends one entry; ring buffer keeps 200; no
  entry contains any payload or record field value (FR-036).
- **Welcome locked-data notice** (`lockedNotice.test.ts`, FR-017b): another account becomes
  current → `nuqta.lockedStores` gains the old id; that account signs out → Welcome with
  `hasLockedStores()` true, notice shown, rendered props/copy contain no id, email, name, count or
  record field; the old account signs in → id removed, notice hidden; removal → id removed;
  a session rejection alone never adds an id; corrupt key → notice hidden, store untouched;
  `welcome.lockedDataNotice` exists in `auth` ar + en.
- **Current local account** (`activeAccount.test.ts`): app opens the `nuqta.activeLocalAccount`
  store with no session / expired session; mismatch with `meta.owner_user_id` → not opened;
  missing key → Welcome, data untouched; sync gate closed unless the server accepts the owner's
  session and no pause reason is set.
- **Profile cache** (`offlineSession.test.ts`): profile stored at init and refreshed after an online
  check; offline open shows the cached profile (FR-037).
- **In-flight reset**: op left `in_flight` at reopen → `pending` → resent once (idempotent).
- **Large queue** (`large-queue.test.ts`): 500 ops drain, no op lost, per-record order kept
  (SC-004 order of magnitude, not a device timing).
- **Storage full**: `runAsync` throws `SQLITE_FULL` → `writeChange` rejects, UI error key, nothing
  marked saved.
- **i18n parity** (`tests/unit/sync/i18nParity.test.ts`): every `sync` key in ar + en (SC-009);
  the one `auth` key (`welcome.lockedDataNotice`) is checked in `lockedNotice.test.ts`.
- **Regression**: existing persons/occasions mocked suites rewritten against the local store keep
  their behavior assertions (list order, search, archive one-way, validation).

## Live (DEV, gated, user approval per run)

Extend `tests/integration/{persons,occasions}/rls-isolation.test.ts` with backend-api.md G1–G8,
G10. G9 is the migration-apply task's md5 check.

## Device (gated)

Quickstart §Offline walkthrough and §Fault scenarios on `Nuqta_API_34` (Arabic + English, light):
airplane mode, force-stop during save, force-stop during sync, revoke session (sign out on the
server side via a second device/session), second-device conflict.

## Failure-recovery scenarios (matrix)

| Scenario | Expected | Proven by |
|---|---|---|
| Kill during local save | all-or-nothing | A2 |
| Kill after request sent, before response | resend → same single effect | A4, in-flight reset |
| Response lost / timeout | reconcile via `last_op_id` | A4 |
| Network flaps mid-queue | remaining ops resume, order kept | A5, A3 |
| 5xx storm | backoff, no block, no data loss | backoff, A3 |
| Session refresh rejected | pause, keep, sign in again | A6 |
| Server validation rejection | block record only, edit/discard | A9 |
| Other-device edit | conflict decision (D1) | A11 |
| Other-device archive | archived_remotely, discard only | A11 |
| Kill during initialization | uninitialized, retried | A10 |
| Failed local migration | rollback, recovery screen, no data loss | A10 |
| Storage full | save rejected visibly | storage full |
| Account deleted elsewhere | sync paused (`auth_required`); data usable, never auto-deleted; removable by D2 or, once inactive, by FR-017e removal — **RB-1b, open, blocks final release** | A12 #9 (current behavior only) |
| Account deletion: lost response / crash / expired session / duplicate | usable, sync paused until reconciled; confirmed → `account_deleted`, keep/remove choice | A12 #1–#4, #7 |
| Account deletion: error, `401`, timeout, `unknown` | never treated as deleted | A12 #2 |
| Account deletion failed | sync resumes, data unchanged | A12 #6 |
| Session rejected / expired | local use continues, sync paused, nothing deleted | A6 |
| Kill between user sign-out steps | marker completes removal on next start | A8 `removal-interrupt` |
| Sign-out with only blocked changes / failed Sync now | dialog, never silent delete | A8 |
| Keep mine with queued edits / repeated conflict / edit-then-undo | no stale or net-unchanged field sent | Keep mine regressions 1–8 |
| Inactive store after another account signed out | Welcome + privacy-safe notice | Welcome locked-data notice |
| Remove inactive store interrupted | completed on next start; active account untouched | A13 #5 |
