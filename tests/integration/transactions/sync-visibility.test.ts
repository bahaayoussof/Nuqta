// 005 T055a (FR-023l, US4 #6 local part, US5 #5): held transaction changes are visible as
// unsynchronized — in the counts the sign-out, account-switch and deletion flows show, and as the
// per-record "not synced yet" marker on rows and details.
import { QueryClient } from '@tanstack/react-query';

import { stepFor } from '@/features/sync/useSignOutFlow';
import { syncIndicator } from '@/features/sync/useSyncStatus';
import {
  transactionDetailQueryOptions,
  transactionsListQueryOptions,
} from '@/features/transactions/useTransactions';
import { createTransaction, updateTransaction } from '@/services/transactions/transactionsRepository';

import { openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

test('held transaction changes are counted and marked not synced on rows and details', async () => {
  const local = await openLocalHarness();
  const personId = (await local.seedPerson({ name: 'Ali' })).id;
  expect(stepFor(await local.store.status())).toEqual({ kind: 'choose' });

  const t = await createTransaction({
    direction: 'PAID',
    amountMinor: 100,
    personId,
    occasionId: null,
    date: '2026-12-01',
    note: null,
  });
  await updateTransaction(t.id, {
    direction: 'PAID',
    amountMinor: 200,
    personId,
    occasionId: null,
    date: '2026-12-01',
    note: null,
  });

  const status = await local.store.status();
  // Sign-out / account switch / deletion dialogs all count `unsynchronized`.
  expect(status.unsynchronized).toBe(2);
  expect(stepFor(status)).toEqual({ kind: 'pending', n: 2, blocked: 0 });
  expect(syncIndicator(status)).toMatchObject({ n: 2 });

  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  const [row] = await qc.fetchQuery(transactionsListQueryOptions);
  expect(row.syncState).toBe('pending');
  expect((await qc.fetchQuery(transactionDetailQueryOptions(t.id))).syncState).toBe('pending');
  local.close();
});
