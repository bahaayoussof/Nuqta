// Foreground sync loop (004). Contract: specs/004-offline-first/contracts/sync-protocol.md §Sync
// loop. One run at a time (re-entrant calls set a rerun flag), one op in flight, head op per
// record only. The gate is re-checked before every send: the stored session must belong to the
// store's account — one account's queue is never sent under another identity (FR-026).
// ponytail: single in-flight op; parallelize per record if SC-004 missed
import { AppState, type NativeEventSubscription } from 'react-native';

import { supabase } from '@/services/auth/supabaseClient';
import type { AccountStore, OutboxOp, StoreStatus } from '@/services/local/accountStore';

import { nextRetry } from './backoff';
import { newestUpdate, pullAll, sendOp, type SendOutcome } from './remote';

export type SyncEngineOptions = {
  /** Extra app-level gate (e.g. the store is still the current local account). */
  gate?: () => boolean | Promise<boolean>;
  onStatus?: (status: StoreStatus) => void;
  /** Display-only notification when a sync run starts (`true`) or finishes (`false`). */
  onRunningChange?: (running: boolean) => void;
  /** Local data changed from the server side (confirm, block, pull) → refetch lists. */
  onChange?: () => void;
};

const FAR_FUTURE = Number.MAX_SAFE_INTEGER;
/** research R7: the connectivity probe interval while foreground. */
const PROBE_MS = 10_000;
/**
 * An incremental pull asks for rows changed since the newest one it saw, less this margin: a
 * write's `updated_at` is its transaction's start, so a slow write can commit after a pull has
 * read past its time. Rows read twice cost nothing (same version → not written).
 */
export const PULL_OVERLAP_MS = 5 * 60_000;

const outcomeLabel = (r: SendOutcome) =>
  r.outcome === 'retry' || r.outcome === 'blocked' ? r.category : r.outcome;

export function createSyncEngine() {
  let store: AccountStore | null = null;
  let options: SyncEngineOptions = {};
  let running: Promise<void> | null = null;
  let rerun = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** After a network/timeout failure: no timer-driven run before this time (no spinning offline). */
  let offlineUntil = 0;
  let appStateSub: NativeEventSubscription | null = null;
  /**
   * Stores fully pulled since the app started. The first pull of each store reads every row, so
   * whatever an incremental pull could have missed is healed at least once per app start.
   */
  const fullyPulled = new WeakSet<AccountStore>();

  const foreground = () => AppState.currentState === 'active';

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  /** data-model §3 Sync gating. `s` must still be the started store. */
  async function gateOpen(s: AccountStore): Promise<boolean> {
    if (store !== s || !foreground()) return false;
    if ((await s.pausedReason()) !== null) return false;
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== s.userId) return false;
    if (!((await options.gate?.()) ?? true)) return false;
    return store === s; // stop() may have run during the awaits above
  }

  /**
   * After a response: apply it only if `s` is still the started store and the session still
   * belongs to its account. Otherwise (sign-out, account switch, stop during the request) the
   * result is dropped and the op goes back to pending in its own store, resent idempotently.
   */
  async function stillOwner(s: AccountStore): Promise<boolean> {
    if (store !== s) return false;
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id === s.userId && store === s;
  }

  /** The store may already be closed (removal / sign-out): `resetInFlight` runs again at open. */
  const release = (s: AccountStore) => s.resetInFlight().catch(() => undefined);

  /**
   * During a run the status shown on screen is re-read at most this often (each read is three
   * queries); the start and the end of a run always emit, so the final count is never stale.
   */
  const STATUS_EMIT_MS = 250;
  let lastEmitAt = 0;

  /** `force` = the start or end of a run; otherwise skipped when the last emit was recent. */
  async function emitStatus(s: AccountStore, force = false) {
    if (!options.onStatus || store !== s) return;
    const now = Date.now();
    if (!force && now - lastEmitAt < STATUS_EMIT_MS) return;
    lastEmitAt = now;
    try {
      const status = await s.status();
      if (store === s) options.onStatus?.(status);
    } catch {
      // Store may already be closed during sign-out or removal.
    }
  }

  async function log(s: AccountStore, op: OutboxOp | null, outcome: string) {
    const entry = {
      at: Date.now(),
      op_id: op?.op_id ?? null,
      entity: op?.entity ?? null,
      kind: op?.kind ?? ('pull' as const),
      outcome,
      http_status: null, // ponytail: postgrest status not surfaced; add if diagnosis needs it
    };
    await s.appendLog(entry);
    if (__DEV__) console.log('[sync]', entry.kind, entry.entity, entry.op_id, outcome);  }

  /** One pass: send due head ops, then pull once the outbox is empty. Returns "data changed". */
  async function pass(s: AccountStore, ignoreBackoff: boolean): Promise<boolean> {
    let changed = false;
    const tried = new Set<number>();
    while (await gateOpen(s)) {
      const due = await s.nextOps(ignoreBackoff ? FAR_FUTURE : Date.now());
      const op = due.find((o) => !tried.has(o.seq));
      if (!op) break;
      tried.add(op.seq);

      const base = (await s.get(op.entity, op.entity_id))?.server_version ?? null;
      // 006 (F10): removed or changed since `nextOps` (e.g. a discard) → nothing is sent.
      if (!(await s.markInFlight(op))) continue;
      if (!(await gateOpen(s))) {
        await release(s);
        return changed;
      }
      const result = await sendOp(op, base, s.userId);
      if (!(await stillOwner(s))) {
        await release(s); // the store may already be closed: nothing else touches it
        return changed;
      }
      await log(s, op, outcomeLabel(result));

      if (result.outcome === 'confirmed') {
        offlineUntil = 0;
        await s.confirm(op, result.row);
        changed = true;
      } else if (result.outcome === 'blocked') {
        // 006 (FR-021d): 23503 while a dependency is still unconfirmed → wait again, net 0 attempts.
        if (result.category === 'dependency_missing' && (await s.waitingOn(op))) {
          await s.markWaiting(op);
        } else {
          await s.markBlocked(op, result.category);
        }
        changed = true;
      } else if (result.outcome === 'auth_required') {
        // ADR-026: pause sync only; the op stays queued and local use continues.
        await s.markRetry(op, 'auth_required', 0);
        await s.pauseSync('auth_required');
        break;
      } else {
        const next = nextRetry(result.category, op.attempts + 1, result.retryAfterMs);
        if (next === 'block') {
          await s.markBlocked(op, result.category);
          changed = true;
        } else {
          await s.markRetry(op, result.category, next.delayMs);
        }
        if (result.category === 'network' || result.category === 'timeout') {
          // Offline: the whole queue waits for this backoff, not just this op — other untried
          // ops are due too and would otherwise be tried one after another without pause.
          if (next !== 'block') offlineUntil = Date.now() + next.delayMs;
          break;
        }
      }
      await emitStatus(s);
    }

    // FR-005: pull once nothing is waiting to be sent (no sendable head op, none in flight).
    // Blocked records — and ops queued behind them — do not hold the pull back: `applyPull`
    // never touches a record that still has ops. Waiting transaction ops are not sendable.
    const sendable = (await s.nextOps(FAR_FUTURE)).length + (await s.status()).inFlight;
    if (sendable === 0 && (await gateOpen(s))) {
      const cursor = fullyPulled.has(s) ? await s.pullCursor() : null;
      const since = cursor === null ? null : new Date(cursor - PULL_OVERLAP_MS).toISOString();
      const pulled = await pullAll(since);
      if (!(await stillOwner(s))) return changed; // rows may be another identity's: never applied
      await log(s, null, pulled.outcome === 'ok' ? 'confirmed' : outcomeLabel(pulled));
      if (pulled.outcome === 'ok') {
        const written =
          (await s.applyPull('person', pulled.rows.person)) +
          (await s.applyPull('occasion', pulled.rows.occasion)) +
          (await s.applyPull('transaction', pulled.rows.transaction));
        // A pull that wrote nothing (the usual case: every row already held) leaves the lists as
        // they are, so it does not make every list query refetch.
        if (written > 0) changed = true;
        // The cursor only moves forward; a full pull starts it, an incremental one advances it.
        const newest = newestUpdate(pulled.rows);
        const held = since === null ? await s.pullCursor() : cursor;
        if (newest !== null && (held === null || newest > held)) await s.setPullCursor(newest);
        if (since === null) fullyPulled.add(s);
      } else if (pulled.outcome === 'auth_required') {
        await s.pauseSync('auth_required');
      }
    }
    return changed;
  }

  async function schedule(s: AccountStore, minDelayMs = 0) {
    clearTimer();
    // Paused or backgrounded → no timer: only a sign-in (resume) or `active` starts a run again.
    if (store !== s || !foreground() || (await s.pausedReason()) !== null) return;
    // Gate closed without a pause = no usable session yet (offline token refresh): probe, so sync
    // starts within PROBE_MS of connectivity returning (SC-004). Never faster — no spinning.
    const at = (await gateOpen(s)) ? await s.nextAttemptAt() : Date.now() + PROBE_MS;
    if (at === null || store !== s) return;
    timer = setTimeout(trigger, Math.max(minDelayMs, offlineUntil - Date.now(), at - Date.now()));
  }

  function run(ignoreBackoff = false): Promise<void> {
    if (running) {
      rerun = true;
      return running;
    }
    const s = store;
    if (!s) return Promise.resolve();
    options.onRunningChange?.(true);
    running = (async () => {
      try {
        await emitStatus(s, true);
        let changed = false;
        do {
          rerun = false;
          changed = (await pass(s, ignoreBackoff)) || changed;
        } while (rerun && store === s);
        if (store !== s) return;
        if (changed) options.onChange?.();
        await schedule(s);
      } catch (e) {
        // A failed run (e.g. "database is locked") must not leave the queue without a timer:
        // retry no sooner than a probe, so a persistent error never spins.
        if (store === s) await schedule(s, PROBE_MS).catch(() => undefined);
        throw e;
      } finally {
        running = null;
        if (store === s) {
          options.onRunningChange?.(false);
          await emitStatus(s, true);
        }
        // A store started while this run was busy with the previous one gets its own run.
        if (store !== null && store !== s) trigger();
      }
    })();
    return running;
  }

  function trigger() {
    run().catch((e: unknown) => {
      if (__DEV__) console.warn('[sync] run failed', e);
    });
  }

  return {
    start(s: AccountStore, opts: SyncEngineOptions = {}) {
      if (store === s) return trigger();
      this.stop();
      store = s;
      options = opts;
      // Clarification Q5: foreground only — background cancels the timer, active re-runs.
      appStateSub = AppState.addEventListener('change', (state) => {
        if (state === 'active') trigger();
        else clearTimer();
      });
      trigger();
    },

    stop() {
      store = null;
      clearTimer();
      appStateSub?.remove();
      appStateSub = null;
    },

    trigger,

    isRunning: () => running !== null,

    /** Sign-out "Sync now": every eligible op once, ignoring backoff; caller re-counts after. */
    async syncUntilIdle() {
      while (running) await running;
      await run(true);
    },
  };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;

export type InitOutcome = 'ready' | 'init_failed' | 'init_needs_connection';

/**
 * First-time setup (US6, research R9): every own row (archived included) is fetched before the
 * transaction; one transaction then writes rows, profile and `initialized_at` — a failure at any
 * point leaves the store uninitialized and is retried as a whole. Rows answered for a session
 * that is no longer the store's account are never written.
 */
export async function initializeStore(s: AccountStore, profile: unknown): Promise<InitOutcome> {
  const sessionUser = async () => (await supabase.auth.getSession()).data.session?.user.id;
  const owner = async () => (await sessionUser()) === s.userId;
  // No request without the owner's own session (local access is never remote authorization).
  // No session at all is usually an expired token that could not refresh offline.
  const before = await sessionUser();
  if (before !== s.userId) return before === undefined ? 'init_needs_connection' : 'init_failed';
  const pulled = await pullAll();
  if (pulled.outcome !== 'ok') {
    const offline =
      pulled.outcome === 'retry' && (pulled.category === 'network' || pulled.category === 'timeout');
    return offline ? 'init_needs_connection' : 'init_failed';
  }
  if (!(await owner())) return 'init_failed';
  await s.initialize(pulled.rows, profile);
  return 'ready';
}

/**
 * T037: after an explicit, successful sign-in of `s`'s own account (the caller knows it was one).
 * Only an `auth_required` pause is lifted, and only while the stored session is that account's;
 * `deletion_pending` / `account_deleted` stay (ADR-025/026). Returns whether sync was resumed.
 */
export async function resumeAfterSignIn(s: AccountStore): Promise<boolean> {
  if ((await s.status()).paused !== 'auth_required') return false;
  if ((await supabase.auth.getSession()).data.session?.user.id !== s.userId) return false;
  await s.resumeSync();
  return true;
}

/** The app's engine; started for the current local account's store (T033). */
export const syncEngine = createSyncEngine();
