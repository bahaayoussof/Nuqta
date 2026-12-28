// Sheet import, the file's occasions (Zaki, Dec 27): the same name and date is the same occasion,
// the user picks which to bring, and may make another beside one that's there.
import {
  type AppOccasion,
  chooseOccasions,
  matchOccasions,
  NO_OCCASION,
  type OccasionChoices,
  pickedItems,
} from '@/features/sheetImport/occasions';
import type {
  FileOccasion,
  FileOccasions,
  OccasionRef,
} from '@/features/sheetImport/workbookTables';

const F = (title: string, date: string | null, number: number | null = null): FileOccasion => ({
  title,
  date,
  number,
  type: 'wedding',
  notes: null,
});
const R = (title: string, date: string | null, number: number | null = null): OccasionRef => ({
  title,
  date,
  number,
});
const A = (id: string, title: string, date: string | null, created = id): AppOccasion => ({
  id,
  title,
  date,
  created_at: created,
  count: 0,
  totalMinor: '0',
});
const file = (list: FileOccasion[], rows: [number, OccasionRef][] = []): FileOccasions => ({
  list,
  byLine: new Map(rows),
});
const items = [2, 3, 4].map((line) => ({ line }));
const none: OccasionChoices = new Map();

const wedding = file(
  [F('فرح أحمد', '2026-05-02'), F('سبوع', null)],
  [
    [2, R('فرح أحمد', '2026-05-02')],
    [3, R('سبوع', null)],
  ],
);

it('adds into the one with the same name and date, and makes the rest', () => {
  const index = matchOccasions(wedding, [A('a', 'فرح احمد', '2026-05-02')]);
  expect(index.entries.map((e) => e.existingId)).toEqual(['a', null]);
  const chosen = chooseOccasions(index, none, items);
  expect(chosen.writes.create.map((o) => [o.title, o.date])).toEqual([['سبوع', null]]);
  expect(chosen.writes.byLine.get(2)).toEqual({ id: 'a' });
  expect(chosen.writes.byLine.get(3)).toEqual({ key: index.entries[1].key });
  expect(chosen.writes.byLine.has(4)).toBe(false);
  expect(chosen.partial).toBe(false);
});

it('the same name on another date is another occasion', () => {
  const index = matchOccasions(wedding, [A('a', 'فرح أحمد', '2025-05-02')]);
  expect(index.entries[0].existingId).toBeNull();
});

it('makes another beside an existing one when asked, with the typed name', () => {
  const index = matchOccasions(wedding, [A('a', 'فرح أحمد', '2026-05-02')]);
  const key = index.entries[0].key;
  const chosen = chooseOccasions(
    index,
    new Map([[key, { ticked: true, createNew: true, name: ' فرح أحمد التاني ' }]]),
    items,
  );
  expect(chosen.writes.create.map((o) => o.title)).toEqual(['فرح أحمد التاني', 'سبوع']);
  expect(chosen.writes.byLine.get(2)).toEqual({ key });
  expect(chosen.names.get(2)).toBe('فرح أحمد التاني');
  // Left as it is, the new one has the same name.
  const same = chooseOccasions(
    index,
    new Map([[key, { ticked: true, createNew: true, name: null }]]),
    items,
  );
  expect(same.writes.create[0].title).toBe('فرح أحمد');
});

it('brings only what is ticked: its rows, and nothing else is made', () => {
  const index = matchOccasions(wedding, []);
  const [first, second] = index.entries.map((e) => e.key);
  const off = { ticked: false, createNew: false, name: null };
  const only = new Map([
    [second, off],
    [NO_OCCASION, off],
  ]);
  expect(pickedItems(index, only, items)).toEqual([{ line: 2 }]);
  const chosen = chooseOccasions(index, only, items);
  expect(chosen.writes.create.map((o) => o.key)).toEqual([first]);
  expect(chosen.partial).toBe(true);
  // Leaving out only the transactions with no occasion is picking too.
  expect(chooseOccasions(index, new Map([[NO_OCCASION, off]]), items).partial).toBe(true);
});

it('pairs numbered twins with Nuqta’s own in the order they were made', () => {
  const twins = file(
    [F('فرح', '2026-05-02', 1), F('فرح', '2026-05-02', 2)],
    [
      [2, R('فرح', '2026-05-02', 2)],
      [3, R('فرح', '2026-05-02', 1)],
    ],
  );
  const index = matchOccasions(twins, [
    A('later', 'فرح', '2026-05-02', '2'),
    A('first', 'فرح', '2026-05-02', '1'),
  ]);
  const chosen = chooseOccasions(index, none, items);
  expect(chosen.writes.create).toEqual([]);
  expect(chosen.writes.byLine.get(2)).toEqual({ id: 'later' });
  expect(chosen.writes.byLine.get(3)).toEqual({ id: 'first' });
});

it('finds the only occasion of a name when a row’s date was edited, and no guess between two', () => {
  const edited = file(
    [F('فرح', '2026-05-02'), F('سبوع', '2026-01-01'), F('سبوع', '2025-01-01')],
    [
      [2, R('فرح', null)],
      [3, R('سبوع', null)],
      [4, R('حاجة تانية', null)],
    ],
  );
  const index = matchOccasions(edited, []);
  expect([...index.byLine.keys()]).toEqual([2]);
  // The others are kept by name, for the screens to say they get no occasion.
  expect([...index.unmatched]).toEqual([
    [3, 'سبوع'],
    [4, 'حاجة تانية'],
  ]);
});

it('several in Nuqta with that name and date: adds into the one picked', () => {
  const twins = [A('a', 'فرح أحمد', '2026-05-02', '1'), A('b', 'فرح أحمد', '2026-05-02', '2')];
  const index = matchOccasions(wedding, twins);
  const [entry] = index.entries;
  expect(entry.several.map((o) => o.id)).toEqual(['a', 'b']);
  // Untouched, the pairing stays the order they were made in.
  expect(chooseOccasions(index, none, items).writes.byLine.get(2)).toEqual({ id: 'a' });
  const picked = (intoId: string) =>
    chooseOccasions(
      index,
      new Map([[entry.key, { ticked: true, createNew: false, name: null, intoId }]]),
      items,
    ).writes.byLine.get(2);
  expect(picked('b')).toEqual({ id: 'b' });
  expect(picked('gone')).toEqual({ id: 'a' });
});

it('one in Nuqta with that name and date: nothing to pick between', () => {
  const index = matchOccasions(wedding, [A('a', 'فرح أحمد', '2026-05-02')]);
  expect(index.entries.map((e) => e.several)).toEqual([[], []]);
});
