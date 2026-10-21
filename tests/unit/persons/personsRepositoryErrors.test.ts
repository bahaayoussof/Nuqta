import { PersonsRepositoryError, toRepositoryError } from '@/services/persons/personsRepository';

/** T013 — contracts/persons-service.md §Errors: network | not_found | server_error. */

// The repository module imports the real client (AsyncStorage-backed); this suite needs none.
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));

describe('toRepositoryError', () => {
  it('request never reached the backend (status 0) → network', () => {
    const error = toRepositoryError({ error: { code: '' }, status: 0 });
    expect(error).toBeInstanceOf(PersonsRepositoryError);
    expect(error.category).toBe('network');
  });

  it('PGRST116 (0 rows: missing, archived or another user’s) → not_found', () => {
    expect(toRepositoryError({ error: { code: 'PGRST116' }, status: 406 }).category).toBe(
      'not_found',
    );
  });

  it('5xx → server_error', () => {
    expect(toRepositoryError({ error: { code: '500' }, status: 500 }).category).toBe(
      'server_error',
    );
  });

  it('check-constraint or RLS rejection → server_error', () => {
    expect(toRepositoryError({ error: { code: '23514' }, status: 400 }).category).toBe(
      'server_error',
    );
    expect(toRepositoryError({ error: { code: '42501' }, status: 403 }).category).toBe(
      'server_error',
    );
  });
});
