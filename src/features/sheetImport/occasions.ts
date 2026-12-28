import { OCCASION_NOTES_MAX_LENGTH, OCCASION_TITLE_MAX_LENGTH } from '@/types/occasions';
import type { OccasionType } from '@/types/occasions';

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
}

export interface OccasionEntry {
  key: string;
  occasion: FileOccasion;
  /** The one in Nuqta with this name and date; null when there is none. */
  existingId: string | null;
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
}

export type OccasionChoices = ReadonlyMap<string, OccasionChoice>;

/** The key of the transactions that have no occasion. */
export const NO_OCCASION = 'none';

const DEFAULT_CHOICE: OccasionChoice = { ticked: true, createNew: false, name: null };

export const choiceFor = (choices: OccasionChoices, key: string): OccasionChoice =>
  choices.get(key) ?? DEFAULT_CHOICE;

const sameAs = (title: string, date: string | null) => `${foldLabel(title)}|${date ?? ''}`;
const entryKey = (o: { title: string; date: string | null; number: number | null }) =>
  `${sameAs(o.title, o.date)}|${o.number ?? 1}`;

/**
 * The file's occasions against Nuqta's: the same name and date is the same occasion. Several of
 * them (numbered in the file) pair up with Nuqta's in the order they were made. A name longer than
 * the app keeps is left out, and its rows have no occasion.
 */
export function matchOccasions(file: FileOccasions, app: readonly AppOccasion[]): OccasionIndex {
  const inApp = new Map<string, string[]>();
  for (const o of [...app].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const key = sameAs(o.title, o.date);
    const ids = inApp.get(key);
    if (ids) ids.push(o.id);
    else inApp.set(key, [o.id]);
  }

  const entries = new Map<string, OccasionEntry>();
  for (const occasion of file.list) {
    if (foldLabel(occasion.title) === '' || occasion.title.length > OCCASION_TITLE_MAX_LENGTH)
      continue;
    const key = entryKey(occasion);
    if (entries.has(key)) continue;
    const existing = inApp.get(sameAs(occasion.title, occasion.date));
    entries.set(key, {
      key,
      occasion,
      existingId: existing?.[(occasion.number ?? 1) - 1] ?? null,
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
  type: OccasionType;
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
    if (entry.existingId !== null && !choice.createNew) {
      targets.set(entry.key, { to: { id: entry.existingId }, name: entry.occasion.title });
      continue;
    }
    const title = entry.existingId === null ? entry.occasion.title : newName(entry, choice);
    const { type, date, notes } = entry.occasion;
    create.push({
      key: entry.key,
      title,
      type,
      date,
      notes: notes && notes.length <= OCCASION_NOTES_MAX_LENGTH ? notes : null,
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

/** The items of what's ticked. */
export function pickedItems<T extends Pick<ImportItem, 'line'>>(
  index: OccasionIndex,
  choices: OccasionChoices,
  items: readonly T[],
): T[] {
  return items.filter((item) => choiceFor(choices, occasionOf(index, item)).ticked);
}
