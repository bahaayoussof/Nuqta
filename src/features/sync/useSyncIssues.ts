import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { occasionsKeys } from '@/features/occasions/useOccasions';
import { personsKeys } from '@/features/persons/usePersons';
import {
  type AccountStore,
  currentStoreOrNull,
  type Entity,
  type LocalRecord,
  type OpKind,
  type OutboxOp,
  type ServerRow,
  type SyncErrorCategory,
} from '@/services/local/accountStore';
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
};

export type SyncIssueAction = 'retry' | 'discard' | 'keepMine' | 'useSaved';

/** Needs Attention card per reason (contracts/ui-states.md §Needs Attention). */
export type SyncIssueView = {
  reasonKey: `reason.${'validation' | 'conflict' | 'conflictArchive' | 'archivedRemotely' | 'generic'}`;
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
  return { reasonKey: 'reason.generic', actions: ['retry', 'discard'], fields: null };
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
    issues.push({
      entityId: op.entity_id,
      entity: op.entity,
      kind: op.kind,
      reason: op.last_error ?? 'unknown_error',
      record,
      changedFields: changedFields(record, await store.ops(op.entity_id)),
    });
  }
  return issues;
}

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

export function syncIssueErrorKey(error: unknown) {
  if (error instanceof RecordMissingError) return 'sync:errors.recordMissing' as const;
  if (error instanceof NeedsConnectionError) return 'sync:errors.needsConnection' as const;
  return null;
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
): Promise<void> {
  if (action === 'retry') await store.retry(entityId);
  else if (action === 'discard') await store.discard(entityId);
  else if (action === 'keepMine')
    await store.resolveKeepMine(entityId, await reRead(store, entityId));
  else await store.resolveUseSaved(entityId, await reRead(store, entityId));

  void queryClient.invalidateQueries({ queryKey: syncIssuesKey(store.userId) });
  void queryClient.invalidateQueries({ queryKey: personsKeys.all });
  void queryClient.invalidateQueries({ queryKey: occasionsKeys.all });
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
    mutationFn: ({ action, entityId }: { action: SyncIssueAction; entityId: string }) =>
      runSyncIssueAction(queryClient, store!, action, entityId),
    networkMode: 'always',
  });

  return {
    issues: query.data ?? [],
    serverRows: serverRows.data ?? {},
    loading: query.isPending && store !== null,
    run: mutation.mutate,
    running: mutation.isPending,
    errorKey: syncIssueErrorKey(mutation.error),
    /** Record the last failed action was for (inline error under that card). */
    errorEntityId: mutation.isError ? mutation.variables.entityId : null,
    failed: mutation.isError,
    store,
  };
}
