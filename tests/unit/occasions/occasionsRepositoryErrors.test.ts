import {
  mapOccasionRow,
  OccasionsRepositoryError,
  toRepositoryError,
} from '@/services/occasions/occasionsRepository';

/** T015 — contracts/occasions-service.md §Errors (network | not_found | server_error) and row mapping. */

// The repository module imports the real client (AsyncStorage-backed); this suite needs none.
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));

describe('toRepositoryError', () => {
  it('request never reached the backend (status 0) → network', () => {
    const error = toRepositoryError({ error: { code: '' }, status: 0 });
    expect(error).toBeInstanceOf(OccasionsRepositoryError);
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

describe('mapOccasionRow', () => {
  const row = {
    id: 'o1',
    title: 'فرح إسلام',
    type: 'wedding' as const,
    occasion_date: '2025-07-12',
    notes: 'قاعة النيل',
    archived_at: null,
    created_at: '2026-10-22T00:00:00Z',
    updated_at: '2026-10-22T01:00:00Z',
  };

  it('maps snake_case columns to the Occasion shape', () => {
    expect(mapOccasionRow(row)).toEqual({
      id: 'o1',
      title: 'فرح إسلام',
      type: 'wedding',
      date: '2025-07-12',
      notes: 'قاعة النيل',
      archivedAt: null,
      createdAt: '2026-10-22T00:00:00Z',
      updatedAt: '2026-10-22T01:00:00Z',
    });
  });

  it('keeps a missing date and notes as null', () => {
    expect(mapOccasionRow({ ...row, occasion_date: null, notes: null })).toMatchObject({
      date: null,
      notes: null,
    });
  });
});
