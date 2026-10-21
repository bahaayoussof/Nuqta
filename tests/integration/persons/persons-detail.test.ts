import { QueryClient } from '@tanstack/react-query';

import {
  personDetailQueryOptions,
  personTransactions,
  personsErrorKey,
} from '@/features/persons/usePersons';
import { deriveBalance } from '@/lib/balance';

import { fakePersons } from '../../helpers/fakePersonsBackend';

/**
 * T039 — View a person's details (spec.md US3, FR-021), against the in-memory persons fake
 * (ADR-020): no real project, no rendered screen.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase,
}));

function newClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
}

beforeEach(() => {
  fakePersons.reset();
});

describe('person details (US3)', () => {
  it('returns an own active person', async () => {
    const row = fakePersons.seed({ name: 'محمد', phone: '01012345678' });
    const person = await newClient().fetchQuery(personDetailQueryOptions(row.id));
    expect(person).toMatchObject({
      id: row.id,
      name: 'محمد',
      phone: '01012345678',
      archivedAt: null,
    });
  });

  it('still returns an own archived person (FR-021)', async () => {
    const row = fakePersons.seed({ name: 'محمد', archived_at: '2026-10-21T00:00:00Z' });
    const person = await newClient().fetchQuery(personDetailQueryOptions(row.id));
    expect(person.archivedAt).toBe('2026-10-21T00:00:00Z');
  });

  it.each([
    ['another user', () => fakePersons.seed({ name: 'غريب', user_id: 'user-b' }).id],
    ['a missing id', () => 'person-missing'],
  ])('%s → not_found', async (_case, idOf) => {
    const error = await newClient()
      .fetchQuery(personDetailQueryOptions(idOf()))
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
  });

  it('balance comes from real transactions only: 0 / settled, empty history', () => {
    const row = fakePersons.seed({ name: 'محمد' });
    const transactions = personTransactions(row.id);
    expect(transactions).toEqual([]);
    expect(deriveBalance(transactions)).toEqual({ balanceMinor: 0, status: 'settled' });
  });
});
