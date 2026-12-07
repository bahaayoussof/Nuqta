// T044: Needs Attention card per reason (contracts/ui-states.md §Needs Attention).
import { issueTitle, syncIssueView } from '@/features/sync/useSyncIssues';
import { formatAmount } from '@/lib/money';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));

test.each([
  ['validation', 'update', 'reason.validation', ['edit', 'discard'], null],
  ['conflict', 'update', 'reason.conflict', ['keepMine', 'useSaved'], 'compare'],
  ['conflict', 'archive', 'reason.conflictArchive', ['keepMine', 'useSaved'], 'saved'],
  ['archived_remotely', 'update', 'reason.archivedRemotely', ['discard'], 'mine'],
  ['not_found', 'update', 'reason.generic', ['retry', 'discard'], null],
  ['forbidden', 'update', 'reason.generic', ['retry', 'discard'], null],
  ['unknown_error', 'create', 'reason.generic', ['retry', 'discard'], null],
  // 006 T055b
  ['dependency_missing', 'create', 'reason.dependencyMissing', ['edit', 'discard'], null],
  ['id_collision', 'create', 'reason.idCollision', ['discard'], null],
] as const)('%s / %s', (reason, kind, reasonKey, actions, fields) => {
  expect(syncIssueView({ reason, kind })).toEqual({ reasonKey, actions, fields });
});

test('006: transaction card title = person name + amount; person/occasion title unchanged', () => {
  const tx = { entity: 'transaction', personName: 'Ali', record: { amount_minor: 150000 } } as const;
  expect(issueTitle(tx as never, 'en')).toBe(`Ali · ${formatAmount(150000, 'en')}`);
  expect(issueTitle({ entity: 'person', personName: null, record: { name: 'Sara' } } as never, 'en')).toBe('Sara');
  expect(issueTitle({ entity: 'occasion', personName: null, record: { title: 'Wedding' } } as never, 'ar')).toBe('Wedding');
});
