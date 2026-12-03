// T044: Needs Attention card per reason (contracts/ui-states.md §Needs Attention).
import { syncIssueView } from '@/features/sync/useSyncIssues';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));

test.each([
  ['validation', 'update', 'reason.validation', ['edit', 'discard'], null],
  ['conflict', 'update', 'reason.conflict', ['keepMine', 'useSaved'], 'compare'],
  ['conflict', 'archive', 'reason.conflictArchive', ['keepMine', 'useSaved'], 'saved'],
  ['archived_remotely', 'update', 'reason.archivedRemotely', ['discard'], 'mine'],
  ['not_found', 'update', 'reason.generic', ['retry', 'discard'], null],
  ['forbidden', 'update', 'reason.generic', ['retry', 'discard'], null],
  ['unknown_error', 'create', 'reason.generic', ['retry', 'discard'], null],
] as const)('%s / %s', (reason, kind, reasonKey, actions, fields) => {
  expect(syncIssueView({ reason, kind })).toEqual({ reasonKey, actions, fields });
});
