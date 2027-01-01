// Big notebooks (audit Jan 1: M1, M2, M3, N1, N2): the reads that no longer sum or read the whole
// notebook must still return exactly what the full reads did. A seeded notebook with ties (same
// day, same stamp) is read page by page and compared with the full aggregates and the client
// oracles.
import { randomUUID } from 'node:crypto';

import { deriveBalanceFromTotals, deriveTotals } from '@/lib/balance';
import { normalizeForSearch } from '@/lib/search';
import { filterOccasionTransactions } from '@/features/occasions/search';
import { filterPersons } from '@/features/persons/search';
import type { HistoryOrder } from '@/services/db/localStore';
import { listOccasionsPage, featuredOccasion } from '@/services/occasions/occasionsRepository';
import { listPersonsPage } from '@/services/persons/personsRepository';
import {
  historySummary,
  listHistoryPage,
  listTransactionsPage,
} from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const NAMES = ['أحمد', 'احمد علي', 'إبراهيم', 'آدم', 'محمد', 'مُنى', 'سارة', 'خالد', 'عمر', 'نور'];
const NOTES = [null, null, 'نقطة الفرح', 'هدية', 'احمد جاب'];

let local: LocalHarness;
let persons: { id: string; name: string; relationship: string | null }[];
let occasions: { id: string; title: string }[];
let transactions: {
  id: string;
  personId: string;
  occasionId: string | null;
  direction: 'RECEIVED' | 'PAID';
  amountMinor: number;
  date: string;
  createdAt: string;
  note: string | null;
}[];

beforeAll(async () => {
  local = await openLocalHarness();
  const { db } = local;
  persons = [];
  occasions = [];
  transactions = [];
  for (let i = 0; i < 30; i++) {
    const name = `${NAMES[i % NAMES.length]} ${i}`;
    const relationship = i % 4 === 0 ? 'صديق' : null;
    const person = { id: randomUUID(), name, relationship };
    await db.runAsync(
      `INSERT INTO persons (id, name, name_norm, phone, relationship, relationship_norm, notes,
         archived_at, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?, NULL, NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      [
        person.id,
        name,
        normalizeForSearch(name),
        relationship,
        relationship === null ? null : normalizeForSearch(relationship),
      ],
    );
    persons.push(person);
  }
  for (let i = 0; i < 9; i++) {
    const title = `فرح ${NAMES[i]}`;
    const date = i % 3 === 0 ? null : `2026-0${1 + (i % 9)}-15`;
    const occasion = { id: randomUUID(), title };
    await db.runAsync(
      `INSERT INTO occasions (id, title, title_norm, occasion_date, notes, archived_at, created_at,
         updated_at)
       VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
      [
        occasion.id,
        title,
        normalizeForSearch(title),
        date,
        `2026-01-0${1 + i}T00:00:00.000Z`,
        '2026-01-01T00:00:00.000Z',
      ],
    );
    occasions.push(occasion);
  }
  for (let i = 0; i < 400; i++) {
    const tx = {
      id: randomUUID(),
      personId: persons[(i * 7) % persons.length].id,
      // One busy occasion, a few others, and transactions with none.
      occasionId: i % 2 === 0 ? occasions[1].id : i % 5 === 0 ? null : occasions[(i * 3) % 9].id,
      direction: (i % 3 === 0 ? 'PAID' : 'RECEIVED') as 'RECEIVED' | 'PAID',
      amountMinor: 100 * (1 + ((i * 37) % 900)),
      // Ties on purpose: few days, and stamps shared by several rows.
      date: `2026-03-${String(1 + (i % 6)).padStart(2, '0')}`,
      createdAt: `2026-03-01T00:00:0${i % 4}.000Z`,
      note: NOTES[i % NOTES.length],
    };
    await db.runAsync(
      `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
         transaction_date, note, note_norm, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [
        tx.id,
        tx.personId,
        tx.occasionId,
        tx.direction,
        tx.amountMinor,
        tx.date,
        tx.note,
        tx.note === null ? null : normalizeForSearch(tx.note),
        tx.createdAt,
        tx.createdAt,
      ],
    );
    transactions.push(tx);
  }
});

afterAll(() => local.close());

/** Newest day first, then newest stamp, then the id: the history's and the tab's order. */
const newestFirst = (a: (typeof transactions)[number], b: (typeof transactions)[number]) =>
  a.date !== b.date
    ? a.date < b.date
      ? 1
      : -1
    : a.createdAt !== b.createdAt
      ? a.createdAt < b.createdAt
        ? 1
        : -1
      : a.id < b.id
        ? -1
        : 1;

async function allPages<T>(
  read: (offset: number) => Promise<{ items: T[]; hasMore?: boolean; total?: number }>,
) {
  const items: T[] = [];
  for (let page = 0; page < 100; page++) {
    const next = await read(items.length);
    items.push(...next.items);
    if (next.hasMore === false || next.items.length === 0) break;
    if (next.total !== undefined && items.length >= next.total) break;
  }
  return items;
}

describe('details history, a page at a time (M3)', () => {
  const busy = () => occasions[1].id;

  it.each<HistoryOrder>(['newest', 'oldest'])(
    'an occasion read in pages of 7 is its whole history, %s first, with no row twice',
    async (order) => {
      const expected = transactions
        .filter((t) => t.occasionId === busy())
        .sort(newestFirst)
        .map((t) => t.id);
      const pages = await allPages((offset) =>
        listHistoryPage({ occasionId: busy(), order, limit: 7, offset }),
      );
      expect(pages.map((t) => t.id)).toEqual(
        order === 'newest' ? expected : [...expected].reverse(),
      );
    },
  );

  it('the last page says nothing follows; a person is paged the same way', async () => {
    const person = persons[3].id;
    const all = transactions.filter((t) => t.personId === person).sort(newestFirst);
    const first = await listHistoryPage({ personId: person, order: 'newest', limit: all.length });
    expect(first.hasMore).toBe(false);
    expect(first.items.map((t) => t.id)).toEqual(all.map((t) => t.id));
    const short = await listHistoryPage({
      personId: person,
      order: 'newest',
      limit: all.length - 1,
    });
    expect(short.hasMore).toBe(true);
    expect(short.items).toHaveLength(all.length - 1);
  });

  it.each(['احمد', 'أحمد', 'الفرح', 'هدية', 'مني', '  '])(
    'the occasion search %p finds what the page’s own filter found',
    async (query) => {
      const full = await allPages((offset) =>
        listHistoryPage({ occasionId: busy(), order: 'newest', limit: 1000, offset }),
      );
      const found = await allPages((offset) =>
        listHistoryPage({ occasionId: busy(), order: 'newest', query, limit: 9, offset }),
      );
      expect(found.map((t) => t.id)).toEqual(
        filterOccasionTransactions(full, query).map((t) => t.id),
      );
    },
  );

  it('the count and the sums cover the whole history, as the rows themselves add up', async () => {
    for (const filter of [{ occasionId: busy() }, { personId: persons[5].id }]) {
      const rows = transactions.filter((t) =>
        'occasionId' in filter
          ? t.occasionId === filter.occasionId
          : t.personId === filter.personId,
      );
      expect(await historySummary(filter)).toEqual({
        count: rows.length,
        ...deriveTotals(rows),
      });
    }
    expect(await historySummary({ personId: 'nobody' })).toEqual({
      count: 0,
      receivedMinor: 0n,
      paidMinor: 0n,
    });
  });
});

describe('tabs over a big notebook (M1, M2, N1)', () => {
  it('every occasions page carries the same count and total as the full sum', async () => {
    const full = new Map(
      (await local.store.listOccasionsWithSums()).map((o) => [
        o.id,
        [o.transaction_count, o.total_minor],
      ]),
    );
    const paged = await allPages((offset) => listOccasionsPage({ limit: 4, offset }));
    expect(paged).toHaveLength(occasions.length);
    for (const occasion of paged) {
      expect([occasion.transactionCount, String(occasion.totalMinor)]).toEqual(
        full.get(occasion.id),
      );
    }
    const featured = await featuredOccasion('2026-04-01');
    expect(featured).not.toBeNull();
    expect([featured!.transactionCount, String(featured!.totalMinor)]).toEqual(
      full.get(featured!.id),
    );
  });

  it.each([
    ['', 'positive'],
    ['', 'negative'],
    ['', 'settled'],
    ['احمد', 'positive'],
    ['احمد', 'negative'],
    ['صديق', 'settled'],
    ['صديق', 'positive'],
    ['نور', 'all'],
  ] as const)('persons %p with status %p agree with the client filter', async (query, status) => {
    const balances = await local.store.balances();
    const items = persons.map((p) => ({
      ...p,
      status: balances.get(p.id)?.status ?? deriveBalanceFromTotals(0n, 0n).status,
    }));
    const expected = filterPersons(items, query, status)
      .map((p) => p.id)
      .sort();
    const paged = await allPages((offset) => listPersonsPage({ query, status, limit: 5, offset }));
    expect(paged.map((p) => p.id).sort()).toEqual(expected);
  });

  it('the Transactions tab counts every match although a page reads only its own rows', async () => {
    const first = await listTransactionsPage({ limit: 10, offset: 0 });
    expect(first.total).toBe(transactions.length);
    expect(first.items.map((t) => t.id)).toEqual(
      [...transactions]
        .sort(newestFirst)
        .slice(0, 10)
        .map((t) => t.id),
    );
    const searched = await listTransactionsPage({ query: 'فرح احمد', limit: 10, offset: 0 });
    const titled = new Set(
      occasions.filter((o) => normalizeForSearch(o.title).includes('فرح احمد')).map((o) => o.id),
    );
    expect(searched.total).toBe(transactions.filter((t) => titled.has(t.occasionId ?? '')).length);
    // A page past the end still has the total.
    expect((await listTransactionsPage({ limit: 10, offset: 5000 })).total).toBe(
      transactions.length,
    );
  });
});
