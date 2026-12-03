// deleteDb must not delete the main file when SQLite silently keeps WAL mode (it answers with the
// mode in effect instead of throwing): that would orphan -wal/-shm.
import { deleteDb } from '@/services/local/db';

const mockDelete = jest.fn(async () => undefined);
let mockMode = 'delete';
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => ({
    execAsync: async () => undefined,
    getAllAsync: async () => [{ journal_mode: mockMode }],
    closeAsync: async () => undefined,
  }),
  deleteDatabaseAsync: (...args: unknown[]) => mockDelete(...(args as [])),
}));

beforeEach(() => mockDelete.mockClear());

test('journal switched → file deleted', async () => {
  mockMode = 'delete';
  await deleteDb('nuqta-x.db');
  expect(mockDelete).toHaveBeenCalledWith('nuqta-x.db');
});

test('still wal → throws, nothing deleted', async () => {
  mockMode = 'wal';
  await expect(deleteDb('nuqta-x.db')).rejects.toMatchObject({
    category: 'io',
    cause: expect.objectContaining({ message: 'journal_mode still wal' }),
  });
  expect(mockDelete).not.toHaveBeenCalled();
});
