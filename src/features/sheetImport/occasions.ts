import { OCCASION_NOTES_MAX_LENGTH, OCCASION_TITLE_MAX_LENGTH } from '@/types/occasions';

import { foldLabel, type ImportItem } from './plan';
import type { FileOccasion, FileOccasions, OccasionRef } from './workbookTables';

/**
 * Sheet import, the file's occasions, pure part (Zaki, Dec 27). The user picks which of them to
 * bring, each with its transactions. One that's already in Nuqta under the same name and date is
 * added into, unless the user asks for another, with a name of its own if they like. Transactions
 * with no occasion are one more thing to pick (`NO_OCCASION`).
 */

export interface AppOccasion {
  id: string;
  title: string;
  date: string | null;
  created_at: string;
  /** How many transactions it holds, and their total: what tells same-named ones apart. */
  count: number;
  totalMinor: string;
}

export interface OccasionEntry {
  key: string;
  occasion: FileOccasion;
  /** The one in Nuqta with this name and date; null when there is none. */
  existingId: string | null;
  /**
   * Nuqta's, oldest first, when several share this name and date: the user says which to add into,
   * and `existingId` is only where that starts. Empty otherwise.
   */
  several: readonly AppOccasion[];
}

export interface OccasionIndex {
  entries: OccasionEntry[];
  /** The entry each transaction row's line belongs to. */
  byLine: ReadonlyMap<number, string>;
  /**
   * The lines that name an occasion which can't be told: not on the file's tab, or one of several
   * with that name and another date. They get no occasion, and the screens say so.
   */
  unmatched: ReadonlyMap<number, string>;
}

export interface OccasionChoice {
  ticked: boolean;
  /** Another occasion instead of adding into the one in Nuqta. */
  createNew: boolean;
  /** The name typed for it; null: the file's. */
  name: string | null;
  /** The one of `several` picked to add into. */
  intoId?: string | null;
}

export type OccasionChoices = ReadonlyMap<string, OccasionChoice>;

/** The key of the transactions that have no occasion. */
export const NO_OCCASION = 'none';

const DEFAULT_CHOICE: OccasionChoice = { ticked: true, createNew: false, name: null };

export const choiceFor = (choices: OccasionChoices, key: string): OccasionChoice =>
  choices.get(key) ?? DEFAULT_CHOICE;

/** The occasion in Nuqta the entry's transactions are added into, unless another is made. */
export const intoId = (entry: OccasionEntry, choice: OccasionChoice): string | null =>
  entry.several.find((o) => o.id === choice.intoId)?.id ?? entry.existingId;

const sameAs = (title: string, date: string | null) => `${foldLabel(title)}|${date ?? ''}`;
const entryKey = (o: { title: string; date: string | null; number: number | null }) =>
  `${sameAs(o.title, o.date)}|${o.number ?? 1}`;

/**
 * The file's occasions against Nuqta's: the same name and date is the same occasion. Several of
 * them (numbered in the file) pair up with Nuqta's in the order they were made; when Nuqta has
 * several, that pairing is only a start and the user can change it (`several`). A name longer than
 * the app keeps is left out, and its rows have no occasion.
 */
export function matchOccasions(file: FileOccasions, app: readonly AppOccasion[]): OccasionIndex {
  const inApp = new Map<string, AppOccasion[]>();
  for (const o of [...app].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const key = sameAs(o.title, o.date);
    const same = inApp.get(key);
    if (same) same.push(o);
    else inApp.set(key, [o]);
  }

  const entries = new Map<string, OccasionEntry>();
  for (const occasion of file.list) {
    if (foldLabel(occasion.title) === '' || occasion.title.length > OCCASION_TITLE_MAX_LENGTH)
      continue;
    const key = entryKey(occasion);
    if (entries.has(key)) continue;
    const existing = inApp.get(sameAs(occasion.title, occasion.date)) ?? [];
    const existingId = existing[(occasion.number ?? 1) - 1]?.id ?? null;
    entries.set(key, {
      key,
      occasion,
      existingId,
      several: existingId !== null && existing.length > 1 ? existing : [],
    });
  }

  // A row whose date was edited by hand still finds the only occasion with its name.
  const find = (ref: OccasionRef): string | undefined => {
    const exact = entryKey(ref);
    if (entries.has(exact)) return exact;
    const named = [...entries.values()].filter(
      (e) => foldLabel(e.occasion.title) === foldLabel(ref.title),
    );
    return named.length === 1 ? named[0].key : undefined;
  };
  const byLine = new Map<number, string>();
  const unmatched = new Map<number, string>();
  for (const [line, ref] of file.byLine) {
    const key = find(ref);
    if (key !== undefined) byLine.set(line, key);
    else unmatched.set(line, ref.title);
  }
  return { entries: [...entries.values()], byLine, unmatched };
}

/** The entry, or `NO_OCCASION`, an item belongs to. */
export const occasionOf = (index: OccasionIndex, item: Pick<ImportItem, 'line'>): string =>
  index.byLine.get(item.line) ?? NO_OCCASION;

export interface NewOccasion {
  key: string;
  title: string;
  date: string | null;
  notes: string | null;
}

export interface OccasionWrites {
  create: NewOccasion[];
  /** By the transaction row's line: an occasion in Nuqta, or one of `create` by its key. */
  byLine: ReadonlyMap<number, { id: string } | { key: string }>;
}

export interface ChosenOccasions {
  writes: OccasionWrites;
  /** The occasion's name each item will be under, by line. */
  names: ReadonlyMap<number, string>;
  /** Some are left unticked: the file isn't being brought whole. */
  partial: boolean;
}

/** The name a new occasion gets: what was typed, else the file's. */
export const newName = (entry: OccasionEntry, choice: OccasionChoice): string =>
  choice.name?.trim().slice(0, OCCASION_TITLE_MAX_LENGTH) || entry.occasion.title;

const fitsNotes = (notes: string | null) => (notes?.length ?? 0) <= OCCASION_NOTES_MAX_LENGTH;

export const OCCASION_DETAILS = ['date', 'notes'] as const;

/** What the file has of an occasion that the one made for it goes without; none when it adds into one. */
export function droppedOccasionDetails(
  entry: OccasionEntry,
  choice: OccasionChoice,
): (typeof OCCASION_DETAILS)[number][] {
  if (!choice.ticked || (entry.existingId !== null && !choice.createNew)) return [];
  const { dateProblem, notes } = entry.occasion;
  return OCCASION_DETAILS.filter((key) => (key === 'date' ? dateProblem : !fitsNotes(notes)));
}

export function chooseOccasions(
  index: OccasionIndex,
  choices: OccasionChoices,
  items: readonly Pick<ImportItem, 'line'>[],
): ChosenOccasions {
  const create: NewOccasion[] = [];
  const targets = new Map<string, { to: { id: string } | { key: string }; name: string }>();
  let partial = false;
  for (const entry of index.entries) {
    const choice = choiceFor(choices, entry.key);
    if (!choice.ticked) {
      partial = true;
      continue;
    }
    const into = intoId(entry, choice);
    if (into !== null && !choice.createNew) {
      targets.set(entry.key, { to: { id: into }, name: entry.occasion.title });
      continue;
    }
    const title = entry.existingId === null ? entry.occasion.title : newName(entry, choice);
    const { date, notes } = entry.occasion;
    create.push({
      key: entry.key,
      title,
      date,
      notes: fitsNotes(notes) ? notes : null,
    });
    targets.set(entry.key, { to: { key: entry.key }, name: title });
  }
  if (!choiceFor(choices, NO_OCCASION).ticked && items.some((i) => !index.byLine.has(i.line)))
    partial = true;

  const byLine = new Map<number, { id: string } | { key: string }>();
  const names = new Map<number, string>();
  for (const [line, key] of index.byLine) {
    const target = targets.get(key);
    if (!target) continue;
    byLine.set(line, target.to);
    names.set(line, target.name);
  }
  return { writes: { create, byLine }, names, partial };
}

/**
 * The new occasions worth making: the ones that get a transaction, and the ones the file has with
 * none. Without the others an old file brought again would leave empty occasions.
 */
export function neededOccasions(
  index: OccasionIndex,
  create: readonly NewOccasion[],
  added: readonly Pick<ImportItem, 'line'>[],
): NewOccasion[] {
  const withRows = new Set(index.byLine.values());
  const used = new Set(added.map((item) => index.byLine.get(item.line)));
  return create.filter(({ key }) => used.has(key) || !withRows.has(key));
}

/** Only the occasions of these rows: Nuqta's own transactions aren't being brought. */
export function onlyOccasionsOf(
  index: OccasionIndex,
  items: readonly Pick<ImportItem, 'line'>[],
): OccasionIndex {
  const used = new Set(items.map((item) => index.byLine.get(item.line)));
  return { ...index, entries: index.entries.filter((e) => used.has(e.key)) };
}

/** The items of what's ticked. */
export function pickedItems<T extends Pick<ImportItem, 'line'>>(
  index: OccasionIndex,
  choices: OccasionChoices,
  items: readonly T[],
): T[] {
  return items.filter((item) => choiceFor(choices, occasionOf(index, item)).ticked);
}
