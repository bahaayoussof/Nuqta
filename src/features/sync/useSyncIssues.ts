import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { occasionsKeys } from '@/features/occasions/useOccasions';
import { personsKeys } from '@/features/persons/usePersons';
import { transactionsKeys } from '@/features/transactions/queries';
import { formatAmount } from '@/lib/money';
import {
  type AccountStore,
  currentStoreOrNull,
  DiscardChangedError,
  type DiscardPlan,
  type Entity,
  type LocalRecord,
  type OpKind,
  type OutboxOp,
  type ServerRow,
  type SyncErrorCategory,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import { isFailure, readById } from '@/services/sync/remote';
import { syncEngine } from '@/services/sync/syncEngine';

/** One blocked record of the Needs Attention screen (contracts/ui-states.md). */
export type SyncIssue = {
  entityId: string;
  entity: Entity;
  /** Kind of the blocked op: an `archive` conflict shows the delete variant. */
  kind: OpKind;
  reason: SyncErrorCategory;
  record: LocalRecord;
  /** Fields the user changed: queued edit keys whose value differs from the last confirmed one. */
  changedFields: string[];
  /** 006, transactions: the referenced person's name (card title), or null when not on device. */
  personName: string | null;
  /** 006, transactions: person/occasion id → name/title, for the compare rows. */
  refNames: Record<string, string>;
};

export type SyncIssueAction = 'retry' | 'discard' | 'keepMine' | 'useSaved';

/** Needs Attention card per reason (contracts/ui-states.md §Needs Attention). */
export type SyncIssueView = {
  reasonKey: `reason.${
    | 'validation'
    | 'conflict'
    | 'conflictArchive'
    | 'archivedRemotely'
    | 'dependencyMissing'
    | 'idCollision'
    | 'generic'}`;
  actions: (SyncIssueAction | 'edit')[];
  /** compare = your change vs saved version; saved / mine = one column only. */
  fields: 'compare' | 'saved' | 'mine' | null;
};

export function syncIssueView({ reason, kind }: Pick<SyncIssue, 'reason' | 'kind'>): SyncIssueView {
  if (reason === 'validation')
    return { reasonKey: 'reason.validation', actions: ['edit', 'discard'], fields: null };
  if (reason === 'conflict')
    return kind === 'archive'
      ? { reasonKey: 'reason.conflictArchive', actions: ['keepMine', 'useSaved'], fields: 'saved' }
      : { reasonKey: 'reason.conflict', actions: ['keepMine', 'useSaved'], fields: 'compare' };
  if (reason === 'archived_remotely')
    return { reasonKey: 'reason.archivedRemotely', actions: ['discard'], fields: 'mine' };
  if (reason === 'dependency_missing')
    return { reasonKey: 'reason.dependencyMissing', actions: ['edit', 'discard'], fields: null };
  // U9: the same id can never succeed → no Retry.
  if (reason === 'id_collision')
    return { reasonKey: 'reason.idCollision', actions: ['discard'], fields: null };
  return { reasonKey: 'reason.generic', actions: ['retry', 'discard'], fields: null };
}

/** Card title: person name / occasion title; a transaction shows its person's name + amount. */
export function issueTitle(
  issue: Pick<SyncIssue, 'entity' | 'personName' | 'record'>,
  language: 'ar' | 'en',
): string {
  if (issue.entity !== 'transaction') return String(issue.record.name ?? issue.record.title ?? '');
  const amount = formatAmount(Number(issue.record.amount_minor), language);
  return issue.personName ? `${issue.personName} · ${amount}` : amount;
}

export const syncIssuesKey = (userId: string | null) => ['sync', 'issues', userId] as const;

const json = (v: unknown) => JSON.stringify(v ?? null);

/** Union of the record's update-op payload keys whose net value differs from the last confirmed value. */
export function changedFields(record: LocalRecord, ops: OutboxOp[]): string[] {
  const saved = record.server_snapshot
    ? (JSON.parse(record.server_snapshot) as Record<string, unknown>)
    : {};
  const keys = new Set(
    ops.filter((o) => o.kind === 'update').flatMap((o) => Object.keys(JSON.parse(o.payload))),
  );
  return [...keys].filter((k) => json(record[k]) !== json(saved[k]));
}

export async function listSyncIssues(store: AccountStore): Promise<SyncIssue[]> {
  const issues: SyncIssue[] = [];
  for (const op of await store.blockedOps()) {
    const record = await store.get(op.entity, op.entity_id);
    if (!record) continue;
    const refNames = op.entity === 'transaction' ? await namesOf(store, record) : {};
    issues.push({
      entityId: op.entity_id,
      entity: op.entity,
      kind: op.kind,
      reason: op.last_error ?? 'unknown_error',
      record,
      changedFields: changedFields(record, await store.ops(op.entity_id)),
      personName: refNames[String(record.person_id)] ?? null,
      refNames,
    });
  }
  return issues;
}

/** Names of the persons/occasions a transaction references now or did when last confirmed. */
async function namesOf(store: AccountStore, record: LocalRecord): Promise<Record<string, string>> {
  const saved = record.server_snapshot ? (JSON.parse(record.server_snapshot) as LocalRecord) : null;
  const names: Record<string, string> = {};
  for (const r of [record, saved]) {
    if (!r) continue;
    const p = r.person_id ? await store.get('person', String(r.person_id)) : null;
    if (p) names[p.id] = String(p.name);
    const o = r.occasion_id ? await store.get('occasion', String(r.occasion_id)) : null;
    if (o) names[o.id] = String(o.title);
  }
  return names;
}

/** 006: which discard dialog to show for `entityId` (FR-022b), evaluated now. */
export const planDiscard = (store: AccountStore, entityId: string) => store.discardPlan(entityId);

/** The server row could not be re-read (offline, failing, rejected): nothing was changed. */
export class NeedsConnectionError extends Error {
  constructor() {
    super('needs_connection');
    this.name = 'NeedsConnectionError';
  }
}

/** The server row is not visible any more (removed, or not this account's): nothing was changed. */
export class RecordMissingError extends Error {
  constructor() {
    super('record_missing');
    this.name = 'RecordMissingError';
  }
}

/**
 * Clarification Q4: Keep mine / Use saved version always start from a fresh server row. Throws
 * before any local write, so a failed read never changes the record or its queue.
 */
export async function reRead(store: AccountStore, entityId: string): Promise<ServerRow> {
  const [head] = await store.ops(entityId);
  if (!head) throw new NeedsConnectionError();
  const row = await readById(head.entity, entityId);
  if (row === null) throw new RecordMissingError();
  if (isFailure(row)) throw new NeedsConnectionError();
  return row;
}

/** 006 (FR-022d): the atomic discard failed; nothing was removed. */
export class CascadeFailedError extends Error {
  constructor(readonly cause: unknown) {
    super('cascade_failed');
    this.name = 'CascadeFailedError';
  }
}

/**
 * Inline message for a failed action (null = no error). Every failure shows something: the store
 * writes in one transaction, so an unexpected error still means nothing was changed.
 */
export function syncIssueErrorKey(error: unknown, action?: SyncIssueAction) {
  if (!error) return null;
  if (error instanceof RecordMissingError) return 'sync:errors.recordMissing' as const;
  if (error instanceof NeedsConnectionError) return 'sync:errors.needsConnection' as const;
  if (error instanceof DiscardChangedError) return 'sync:cascade.changed' as const;
  if (error instanceof CascadeFailedError) return 'sync:cascade.failed' as const;
  if (error instanceof LocalStoreError && error.category === 'storage_full')
    return 'transactions:errors.storageFull' as const;
  return action === 'discard' ? ('sync:cascade.failed' as const) : ('sync:errors.actionFailed' as const);
}

/**
 * The actions (FR-016a/016b). The caller shows the confirmations first (`discard`, `useSaved`).
 * Afterwards the lists refetch and the engine runs; its own gate decides whether anything is sent.
 */
export async function runSyncIssueAction(
  queryClient: QueryClient,
  store: AccountStore,
  action: SyncIssueAction,
  entityId: string,
  /** 006: the plan the user confirmed (never-confirmed person/occasion), see `planDiscard`. */
  expected?: DiscardPlan,
): Promise<void> {
  if (action === 'retry') await store.retry(entityId);
  else if (action === 'discard' && expected) {
    await store.discard(entityId, expected).catch((e: unknown) => {
      throw e instanceof DiscardChangedError ? e : new CascadeFailedError(e);
    });
  } else if (action === 'discard') await store.discard(entityId);
  else if (action === 'keepMine')
    await store.resolveKeepMine(entityId, await reRead(store, entityId));
  else await store.resolveUseSaved(entityId, await reRead(store, entityId));

  void queryClient.invalidateQueries({ queryKey: syncIssuesKey(store.userId) });
  void queryClient.invalidateQueries({ queryKey: personsKeys.all });
  void queryClient.invalidateQueries({ queryKey: occasionsKeys.all });
  void queryClient.invalidateQueries({ queryKey: transactionsKeys.all }); // 006: balances, counts
  syncEngine.trigger();
}

/** Blocked records of the current local account and their recovery actions (T039). */
export function useSyncIssues() {
  const queryClient = useQueryClient();
  const store = currentStoreOrNull();
  const query = useQuery({
    queryKey: syncIssuesKey(store?.userId ?? null),
    queryFn: () => listSyncIssues(store!),
    enabled: store !== null,
    networkMode: 'always', // local reads
  });
  // The saved version of a conflict is what the server holds now, not the last confirmed value;
  // without an answer (offline) the card falls back to the last confirmed one.
  const conflicts = (query.data ?? []).filter((i) => i.reason === 'conflict');
  const serverRows = useQuery({
    queryKey: ['sync', 'issues', 'server', store?.userId, conflicts.map((i) => i.entityId)],
    queryFn: async () => {
      const rows: Record<string, ServerRow> = {};
      for (const { entity, entityId } of conflicts) {
        const row = await readById(entity, entityId);
        if (row && !isFailure(row)) rows[entityId] = row;
      }
      return rows;
    },
    enabled: conflicts.length > 0,
    retry: false,
    networkMode: 'always',
  });
  const mutation = useMutation({
    mutationFn: ({
      action,
      entityId,
      expected,
    }: {
      action: SyncIssueAction;
      entityId: string;
      expected?: DiscardPlan;
    }) => runSyncIssueAction(queryClient, store!, action, entityId, expected),
    networkMode: 'always',
  });

  return {
    issues: query.data ?? [],
    serverRows: serverRows.data ?? {},
    loading: query.isPending && store !== null,
    /** The list itself could not be read: an error state, never "nothing to review". */
    listFailed: query.isError,
    refetch: query.refetch,
    run: mutation.mutate,
    running: mutation.isPending,
    errorKey: syncIssueErrorKey(mutation.error, mutation.variables?.action),
    /** Record the last failed action was for (inline error under that card). */
    errorEntityId: mutation.isError ? mutation.variables.entityId : null,
    failed: mutation.isError,
    store,
  };
}
