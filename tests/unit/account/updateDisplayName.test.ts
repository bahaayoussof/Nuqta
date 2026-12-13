import { AuthRetryableFetchError } from '@supabase/supabase-js';

import { AuthRepositoryError, updateDisplayName } from '@/services/auth/authRepository';

/**
 * 012 T023 — updateDisplayName (research R9, contracts/auth-repository.md): writes the trimmed name
 * and `updated_at` to the caller's own row and returns the mapped profile. 401 (JWT rejected after
 * supabase-js already refreshed) → `invalid_session` (analysis U2); no answer → `network`.
 */

const mockAuth = { getSession: jest.fn() };
const mockUpdate = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
    from: () => ({
      update: (payload: unknown) => {
        mockUpdate(payload);
        return {
          eq: (column: string, value: string) => {
            mockEq(column, value);
            return { select: () => ({ single: mockSingle }) };
          },
        };
      },
    }),
  },
}));

const row = {
  id: 'user-1',
  email: 'a@example.com',
  display_name: 'New Name',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-12-10T00:00:00Z',
};

const categoryOf = async () => {
  try {
    await updateDisplayName('x');
  } catch (error) {
    return error instanceof AuthRepositoryError ? error.category : 'not-a-repository-error';
  }
  return 'no-error';
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.getSession.mockResolvedValue({
    data: { session: { user: { id: 'user-1' } } },
    error: null,
  });
});

it('updates the trimmed name on the own row and returns the profile', async () => {
  mockSingle.mockResolvedValue({ data: row, error: null, status: 200 });
  const profile = await updateDisplayName('  New Name  ');
  expect(mockUpdate).toHaveBeenCalledWith({
    display_name: 'New Name',
    updated_at: expect.any(String),
  });
  expect(mockEq).toHaveBeenCalledWith('id', 'user-1');
  expect(profile).toMatchObject({ id: 'user-1', displayName: 'New Name' });
});

it.each([
  [401, 'invalid_session'],
  [0, 'network'],
  [500, 'server_error'],
  [406, 'server_error'],
])('PostgREST status %i → %s', async (status, expected) => {
  mockSingle.mockResolvedValue({ data: null, error: { message: 'x' }, status });
  expect(await categoryOf()).toBe(expected);
});

it('no stored session → invalid_session, nothing sent', async () => {
  mockAuth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  expect(await categoryOf()).toBe('invalid_session');
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('session refresh unreachable → network, nothing sent', async () => {
  mockAuth.getSession.mockResolvedValue({
    data: { session: null },
    error: new AuthRetryableFetchError('Failed to fetch', 0),
  });
  expect(await categoryOf()).toBe('network');
  expect(mockUpdate).not.toHaveBeenCalled();
});
