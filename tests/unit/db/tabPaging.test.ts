// Tab paging (PR #69 follow-up): the tab lists read paged, SQL-backed search/filter/count
// instead of loading every row. The client oracles (`filterPersons`, `filterOccasions`,
// `filterTransactions`, `countByStatus`, `countByDirection`) are the reference for what
// "matches" means — the SQL page must return the same rows, in the same order, with the same
// counts. Tests run over a real store (`node:sqlite`) via the repositories.
import { normalizeForSearch } from '@/lib/search';
import { countByStatus, filterPersons } from '@/features/persons/search';
import type { BalanceStatus } from '@/lib/balance';
import { countPersonsByStatus, listPersonsPage } from '@/services/persons/personsRepository';
import {
  countActiveOccasions,
  featuredOccasion,
  listOccasionsPage,
} from '@/services/occasions/occasionsRepository';
import {
  countTransactionsByDirection,
  listTransactionsPage,
} from '@/services/transactions/transactionsRepository';
import { migrations, runMigrations, SCHEMA_VERSION } from '@/services/db/schema';
import type { LocalRecord } from '@/services/db/localStore';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let local: LocalHarness;

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(() => local.close());

/** The page query's order, in JS: folded name, then raw name, then id (the SQL tie-breaks). */
const bySqlOrder = (a: { name: string; id: string }, b: { name: string; id: string }) => {
  const na = normalizeForSearch(a.name);
  const nb = normalizeForSearch(b.name);
  if (na !== nb) return na < nb ? -1 : 1;
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

const userVersion = async (db: ReturnType<typeof openNodeSqliteDb>) =>
  (await db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version;

// --- persons ----------------------------------------------------------------------------------

type PersonSeed = { name: string; relationship: string | null };

async function seedPersons(): Promise<(PersonSeed & { id: string; status: BalanceStatus })[]> {
  const seeds: PersonSeed[] = [
    { name: 'أحمد', relationship: 'صديق مقرب' },
    { name: 'احمد', relationship: null },
    { name: 'إبراهيم', relationship: 'ابن عم' },
    { name: 'آدم', relationship: 'صديق' },
    { name: 'محمد طارق', relationship: null },
    { name: 'خالد', relationship: null },
    { name: 'سارة', relationship: 'جارة' },
    { name: 'عميل ١٢٣', relationship: null },
    { name: 'خصم 50%', relationship: null },
  ];
  const rows: (PersonSeed & { id: string })[] = [];
  for (const seed of seeds) {
    const row = await local.seedPerson(seed);
    rows.push({ ...seed, id: row.id });
  }
  // Balances: أحمد positive (received more), إبراهيم negative (paid more), آدم settled (even).
  const byName = new Map(rows.map((r) => [r.name, r.id]));
  const tx = (n: number, person: string, direction: 'RECEIVED' | 'PAID', amount: number) =>
    local.store.writeChange('transaction', 'create', `tx-persons-${n}`, {
      person_id: byName.get(person)!,
      occasion_id: null,
      direction,
      amount_minor: amount,
      transaction_date: '2026-12-01',
      note: null,
    });
  await tx(1, 'أحمد', 'RECEIVED', 100000);
  await tx(2, 'إبراهيم', 'PAID', 50000);
  await tx(3, 'آدم', 'RECEIVED', 20000);
  await tx(4, 'آدم', 'PAID', 20000);
  const balances = await local.store.balances();
  return rows.map((r) => ({
    ...r,
    status: balances.get(r.id)?.status ?? 'settled',
  }));
}

describe('persons page', () => {
  it('pages load in order, disjoint, and their union is the full filtered list', async () => {
    const persons = await seedPersons();
    const oracle = [...persons].sort(bySqlOrder);
    const first = await listPersonsPage({ limit: 3, offset: 0 });
    const second = await listPersonsPage({ limit: 3, offset: 3 });
    const third = await listPersonsPage({ limit: 3, offset: 6 });
    expect(first.total).toBe(9);
    expect(second.total).toBe(9);
    expect(third.total).toBe(9);
    const ids = [...first.items, ...second.items, ...third.items].map((p) => p.id);
    expect(ids).toEqual(oracle.map((p) => p.id));
    expect(first.items.map((p) => p.name)).toEqual(oracle.slice(0, 3).map((p) => p.name));
    // A page past the end is empty, and still reports the total.
    expect((await listPersonsPage({ limit: 3, offset: 9 })).items).toEqual([]);
    expect((await listPersonsPage({ limit: 3, offset: 9 })).total).toBe(9);
  });

  it('each page sums its own people’s transactions, as the status filter’s full sum does', async () => {
    await seedPersons();
    const sums = (page: Awaited<ReturnType<typeof local.store.listPersonsPage>>) =>
      Object.fromEntries(page.items.map((p) => [p.name, `${p.received}/${p.paid}`]));
    const small = [0, 3, 6].map((offset) => local.store.listPersonsPage({ limit: 3, offset }));
    const paged = Object.assign({}, ...(await Promise.all(small)).map(sums));
    expect(paged).toMatchObject({
      أحمد: '100000/0',
      إبراهيم: '0/50000',
      آدم: '20000/20000',
      خالد: '0/0',
    });
    for (const status of ['positive', 'negative', 'settled'] as const) {
      expect(paged).toMatchObject(sums(await local.store.listPersonsPage({ status })));
    }
    // A search picks the people first too: theirs are the only sums.
    expect(sums(await local.store.listPersonsPage({ query: 'ادم' }))).toEqual({
      آدم: '20000/20000',
    });
  });

  it('search folds Arabic the client way: hamza, tashkeel, tatweel, Arabic-Indic digits', async () => {
    const persons = await seedPersons();
    const oracle = [...persons].sort(bySqlOrder);
    const names = async (query: string) =>
      (await listPersonsPage({ query })).items.map((p) => p.name);
    expect(await names('احمد')).toEqual(filterPersons(oracle, 'احمد', 'all').map((p) => p.name));
    expect(await names('احمد')).toEqual(['أحمد', 'احمد']);
    expect(await names('صديق')).toEqual(['أحمد', 'آدم']);
    expect(await names('ابن عم')).toEqual(['إبراهيم']);
    expect(await names('مـحمد')).toEqual(['محمد طارق']); // tatweel in the query
    expect(await names('مُحمد')).toEqual(['محمد طارق']); // tashkeel in the query
    expect(await names('123')).toEqual(['عميل ١٢٣']); // ASCII digits find Arabic-Indic ones
    expect(await names('١٢٣')).toEqual(['عميل ١٢٣']);
    expect(await names('خطوبة')).toEqual([]);
  });

  it('LIKE wildcards match literally: % finds only the row that holds one', async () => {
    await seedPersons();
    const names = async (query: string) =>
      (await listPersonsPage({ query })).items.map((p) => p.name);
    expect(await names('%')).toEqual(['خصم 50%']);
    expect(await names('50%')).toEqual(['خصم 50%']);
    expect(await names('_')).toEqual([]);
  });

  it('status filter and chip counts agree with the client oracles', async () => {
    const persons = await seedPersons();
    const oracle = [...persons].sort(bySqlOrder);
    expect(await countPersonsByStatus()).toEqual(countByStatus(persons));
    expect(await countPersonsByStatus()).toEqual({
      all: 9,
      positive: 1,
      negative: 1,
      settled: 7,
    });
    const names = async (status: 'positive' | 'negative' | 'settled') =>
      (await listPersonsPage({ status })).items.map((p) => p.name);
    expect(await names('positive')).toEqual(
      filterPersons(oracle, '', 'positive').map((p) => p.name),
    );
    expect(await names('positive')).toEqual(['أحمد']);
    expect(await names('negative')).toEqual(['إبراهيم']);
    expect(await names('settled')).toEqual(filterPersons(oracle, '', 'settled').map((p) => p.name));
    // Search and filter compose; the counts are not narrowed by the search.
    expect(
      (await listPersonsPage({ query: 'صديق', status: 'settled' })).items.map((p) => p.name),
    ).toEqual(['آدم']);
    expect(await countPersonsByStatus()).toEqual({
      all: 9,
      positive: 1,
      negative: 1,
      settled: 7,
    });
  });

  it('a write folds its search text; a partial update keeps it; a rename refolds it', async () => {
    const created = await local.store.writeChange('person', 'create', 'p-norm', {
      name: 'أحمد',
      phone: null,
      relationship: 'صديق',
      notes: null,
    });
    expect(created).not.toBeNull();
    const norm = async () =>
      (
        await local.db.getAllAsync<{ name_norm: string; relationship_norm: string | null }>(
          'SELECT name_norm, relationship_norm FROM persons WHERE id = ?',
          ['p-norm'],
        )
      )[0];
    expect(await norm()).toEqual({ name_norm: 'احمد', relationship_norm: 'صديق' });
    // A phone-only edit leaves the folded text alone.
    await local.store.writeChange('person', 'update', 'p-norm', { phone: '0100' });
    expect(await norm()).toEqual({ name_norm: 'احمد', relationship_norm: 'صديق' });
    // A rename refolds the new name.
    await local.store.writeChange('person', 'update', 'p-norm', { name: 'إبراهيم' });
    expect(await norm()).toEqual({ name_norm: 'ابراهيم', relationship_norm: 'صديق' });
    // A kept-by-name person keeps the name (and its fold) but loses the relationship fold.
    await local.store.writeChange('transaction', 'create', 'tx-norm', {
      person_id: 'p-norm',
      occasion_id: null,
      direction: 'RECEIVED',
      amount_minor: 100,
      transaction_date: '2026-12-01',
      note: null,
    });
    await local.store.remove('person', 'p-norm', { keepTransactions: true });
    const kept = (await local.store.get('person', 'p-norm'))!;
    expect(kept.name).toBe('إبراهيم');
    expect(kept.relationship_norm).toBeNull();
    expect(kept.name_norm).toBe('ابراهيم');
  });
});

// --- occasions --------------------------------------------------------------------------------

async function seedOccasions() {
  const rows: LocalRecord[] = [];
  rows.push(await local.seedOccasion({ title: 'فرح إسلام', occasion_date: '2026-06-15' }));
  rows.push(await local.seedOccasion({ title: 'سبوع ندى' }));
  rows.push(await local.seedOccasion({ title: 'عيد ميلاد إسلام', occasion_date: '2026-07-12' }));
  rows.push(await local.seedOccasion({ title: 'خطوبة سارة', occasion_date: '2026-05-01' }));
  rows.push(await local.seedOccasion({ title: 'بدون تاريخ' }));
  return rows;
}

describe('occasions page', () => {
  it('pages load newest date first, undated last, with the transaction count on each row', async () => {
    const occasions = await seedOccasions();
    expect(await countActiveOccasions()).toBe(5);
    const person = await local.seedPerson({ name: 'محمد' });
    const tx = (n: number, occasionId: string) =>
      local.store.writeChange('transaction', 'create', `tx-occ-${n}`, {
        person_id: person.id,
        occasion_id: occasionId,
        direction: 'RECEIVED',
        amount_minor: 100,
        transaction_date: '2026-12-01',
        note: null,
      });
    await tx(1, occasions[0].id);
    await tx(2, occasions[0].id);
    await tx(3, occasions[2].id);
    const first = await listOccasionsPage({ limit: 2, offset: 0 });
    const second = await listOccasionsPage({ limit: 2, offset: 2 });
    const third = await listOccasionsPage({ limit: 2, offset: 4 });
    expect(first.total).toBe(5);
    const titles = [...first.items, ...second.items, ...third.items].map((o) => o.title);
    expect(titles).toEqual([
      'عيد ميلاد إسلام',
      'فرح إسلام',
      'خطوبة سارة',
      'بدون تاريخ',
      'سبوع ندى',
    ]);
    const counts = new Map(
      [...first.items, ...second.items, ...third.items].map((o) => [o.title, o.transactionCount]),
    );
    expect(counts.get('فرح إسلام')).toBe(2);
    expect(counts.get('عيد ميلاد إسلام')).toBe(1);
    expect(counts.get('سبوع ندى')).toBe(0);
  });

  it('each total is the one on the occasion’s own page: every amount, received and paid', async () => {
    const [wedding, , birthday] = await seedOccasions();
    const person = await local.seedPerson({ name: 'محمد' });
    const tx = (n: number, over: Partial<LocalRecord>) =>
      local.store.writeChange('transaction', 'create', `tx-sum-${n}`, {
        person_id: person.id,
        occasion_id: wedding.id,
        direction: 'RECEIVED',
        amount_minor: 10050,
        transaction_date: '2026-12-01',
        note: null,
        ...over,
      });
    await tx(1, {});
    await tx(2, { direction: 'PAID', amount_minor: 30025000 });
    await tx(3, { occasion_id: birthday.id, amount_minor: 7550 });
    await tx(4, { occasion_id: null, amount_minor: 999 });
    const { items } = await listOccasionsPage({});
    for (const item of items) {
      // As the occasion's page adds them up.
      let sum = 0n;
      for (const t of await local.store.listTransactionsWithNames({ occasionId: item.id }))
        sum += BigInt(t.amount_minor as number);
      expect([item.title, item.totalMinor]).toEqual([item.title, sum]);
    }
    expect(items.find((o) => o.id === wedding.id)?.totalMinor).toBe(30035050n);
    expect(await featuredOccasion('2026-06-01')).toMatchObject({
      id: wedding.id,
      totalMinor: 30035050n,
      transactionCount: 2,
    });
  });

  it('on top: the nearest occasion to come, today included, else the latest; undated only alone', async () => {
    expect(await featuredOccasion('2026-06-01')).toBeNull();
    await local.seedOccasion({ title: 'بدون تاريخ' });
    expect(await featuredOccasion('2026-06-01')).toMatchObject({
      title: 'بدون تاريخ',
      upcoming: false,
    });
    await seedOccasions(); // May 1, June 15, July 12
    const onTop = async (today: string) => {
      const o = await featuredOccasion(today);
      return [o?.title, o?.upcoming];
    };
    expect(await onTop('2026-05-01')).toEqual(['خطوبة سارة', true]);
    expect(await onTop('2026-05-02')).toEqual(['فرح إسلام', true]);
    expect(await onTop('2026-07-12')).toEqual(['عيد ميلاد إسلام', true]);
    expect(await onTop('2026-07-13')).toEqual(['عيد ميلاد إسلام', false]);
  });

  it('title search folds Arabic and keeps the list order', async () => {
    await seedOccasions();
    const titles = async (query: string) =>
      (await listOccasionsPage({ query })).items.map((o) => o.title);
    expect(await titles('اسلام')).toEqual(['عيد ميلاد إسلام', 'فرح إسلام']);
    expect(await titles('ندى')).toEqual(['سبوع ندى']);
    expect(await titles('خطوبة')).toEqual(['خطوبة سارة']);
    expect(await titles('زفاف')).toEqual([]);
  });
});

// --- transactions -----------------------------------------------------------------------------

async function seedTransactions() {
  const p1 = await local.seedPerson({ name: 'محمد' });
  const p2 = await local.seedPerson({ name: 'أحمد سمير' });
  const p3 = await local.seedPerson({ name: 'سارة' });
  const p4 = await local.seedPerson({ name: 'Omar' });
  const o1 = await local.seedOccasion({ title: 'فرح إسلام', occasion_date: '2026-06-15' });
  const o2 = await local.seedOccasion({ title: 'عيد ميلاد مريم', occasion_date: '2026-07-12' });
  const tx = (
    id: string,
    personId: string,
    occasionId: string | null,
    direction: 'RECEIVED' | 'PAID',
    date: string,
    note: string | null,
  ) =>
    local.store.writeChange('transaction', 'create', id, {
      person_id: personId,
      occasion_id: occasionId,
      direction,
      amount_minor: 100,
      transaction_date: date,
      note,
    });
  await tx('t1', p2.id, o1.id, 'RECEIVED', '2026-12-01', null);
  await tx('t2', p3.id, o2.id, 'PAID', '2026-12-02', 'هدية');
  await tx('t3', p1.id, null, 'RECEIVED', '2026-12-03', 'نقطة الفرح');
  await tx('t4', p4.id, null, 'PAID', '2026-12-04', null);
  await tx('t5', p2.id, null, 'PAID', '2026-12-05', 'مُبارك');
  return { p1, p2, p3, p4, o1, o2 };
}

describe('transactions page', () => {
  it('pages load newest first and their union is the full list', async () => {
    await seedTransactions();
    const first = await listTransactionsPage({ limit: 2, offset: 0 });
    const second = await listTransactionsPage({ limit: 2, offset: 2 });
    const third = await listTransactionsPage({ limit: 2, offset: 4 });
    expect(first.total).toBe(5);
    expect([...first.items, ...second.items, ...third.items].map((t) => t.id)).toEqual([
      't5',
      't4',
      't3',
      't2',
      't1',
    ]);
  });

  it('search finds person, occasion and note — folded the client way', async () => {
    await seedTransactions();
    const ids = async (query: string) =>
      (await listTransactionsPage({ query })).items.map((t) => t.id);
    expect(await ids('احمد')).toEqual(['t5', 't1']);
    expect(await ids('مريم')).toEqual(['t2']);
    expect(await ids('هديه')).toEqual(['t2']);
    expect(await ids('الفرح')).toEqual(['t3']);
    expect(await ids('مبارك')).toEqual(['t5']); // tashkeel in the stored note
    expect(await ids('omar')).toEqual(['t4']);
    expect(await ids('زفاف')).toEqual([]);
  });

  it('direction / person / occasion filters and chip counts agree with the client oracles', async () => {
    const refs = await seedTransactions();
    expect(await countTransactionsByDirection()).toEqual({ all: 5, RECEIVED: 2, PAID: 3 });
    const ids = async (params: Parameters<typeof listTransactionsPage>[0]) =>
      (await listTransactionsPage(params)).items.map((t) => t.id);
    expect(await ids({ direction: 'RECEIVED' })).toEqual(['t3', 't1']);
    expect(await ids({ direction: 'PAID' })).toEqual(['t5', 't4', 't2']);
    expect(await ids({ personId: refs.p2.id })).toEqual(['t5', 't1']);
    expect(await ids({ occasionId: refs.o1.id })).toEqual(['t1']);
    expect(await ids({ query: 'فرح', direction: 'RECEIVED' })).toEqual(['t3', 't1']);
    expect(await ids({ query: 'فرح', direction: 'PAID' })).toEqual([]);
    // The counts are not narrowed by the search.
    await listTransactionsPage({ query: 'فرح' });
    expect(await countTransactionsByDirection()).toEqual({ all: 5, RECEIVED: 2, PAID: 3 });
  });
});

// --- migration 4 --------------------------------------------------------------------------------

describe('migration 4', () => {
  it('backfills normalized search text for rows written before the columns existed', async () => {
    const db = openNodeSqliteDb();
    await runMigrations(db, migrations.slice(0, 3));
    await db.execAsync(`
      INSERT INTO persons (id, name, phone, relationship, notes, archived_at, created_at, updated_at)
        VALUES ('p1', 'أحمد', NULL, 'صديق', NULL, NULL, 'c', 'u');
      INSERT INTO occasions (id, title, type, occasion_date, notes, archived_at, created_at, updated_at)
        VALUES ('o1', 'فرح إسلام', 'wedding', '2026-06-15', NULL, NULL, 'c', 'u');
      INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date, note, archived_at, created_at, updated_at)
        VALUES ('t1', 'p1', 'o1', 'RECEIVED', 100, '2026-12-01', 'مُبارك', NULL, 'c', 'u');
    `);
    await runMigrations(db);
    expect(await userVersion(db)).toBe(SCHEMA_VERSION);
    expect(
      await db.getAllAsync('SELECT name_norm, relationship_norm FROM persons WHERE id = ?', ['p1']),
    ).toEqual([{ name_norm: 'احمد', relationship_norm: 'صديق' }]);
    expect(await db.getAllAsync('SELECT title_norm FROM occasions WHERE id = ?', ['o1'])).toEqual([
      { title_norm: 'فرح اسلام' },
    ]);
    expect(await db.getAllAsync('SELECT note_norm FROM transactions WHERE id = ?', ['t1'])).toEqual(
      [{ note_norm: 'مبارك' }],
    );
    db.close();
  });
});
