// One-time move of a notebook kept by the account-based build. That build stored each signed-in
// account's notebook in `nuqta-<user id>.db`; this build keeps one notebook in `nuqta.db`. When
// `nuqta.db` holds nothing yet, the old notebook's records and profile are copied in once, in one
// transaction. The old file is only read, never changed or removed, so nothing is lost if the copy
// fails (the store stays empty and the next start tries again).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, Paths } from 'expo-file-system';

import { sqlitePath } from './dbFiles';
import type { LocalStore } from './localStore';
import {
  backfillSearchText,
  purgeHidden,
  RECORD_TABLES,
  SEARCH_COLUMNS,
  TABLE_COLUMNS,
} from './schema';

const LEGACY_FILE_RE = /^nuqta-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.db$/;

/** The account the old build had open (AsyncStorage key of that build). */
const LEGACY_ACTIVE_KEY = 'nuqta.activeLocalAccount';

const quote = (path: string) => `'${path.replace(/'/g, "''")}'`;

/** The old build's notebooks on this phone (`nuqta-<user id>.db`); none when unreadable. */
export function legacyStoreFiles(): string[] {
  try {
    const dir = new Directory(Paths.document, 'SQLite');
    if (!dir.exists) return [];
    return dir
      .list()
      .map((entry) => entry.name)
      .filter((name) => LEGACY_FILE_RE.test(name));
  } catch {
    return [];
  }
}

/**
 * The old notebook to bring over: the account that was open in the old build, or else the only
 * old notebook on the phone. Several old notebooks with none open → none (we can't tell whose).
 */
export async function findLegacyStoreFile(): Promise<string | null> {
  const names = legacyStoreFiles();
  if (names.length === 0) return null;
  const active = await AsyncStorage.getItem(LEGACY_ACTIVE_KEY).catch(() => null);
  if (active !== null && names.includes(`nuqta-${active}.db`)) return `nuqta-${active}.db`;
  return names.length === 1 ? names[0] : null;
}

/**
 * Nothing was ever kept here. A notebook the user emptied by hand holds deletion marks: copying the
 * old one in again would bring back what they deleted (audit Dec 24, #22).
 */
async function isEmpty(store: LocalStore): Promise<boolean> {
  const c = await store.counts();
  return c.persons + c.occasions + c.transactions === 0 && (await store.deletedCount()) === 0;
}

/**
 * Copies the old notebook into an empty store. Returns true when something was copied. Only the
 * record columns this build knows are read; the old build's sync columns stay behind. The old
 * build has no normalized search columns, so only the text columns are copied and the search
 * text is backfilled from them, in the same transaction.
 */
export async function importLegacyStore(
  store: LocalStore,
  fileName: string | null = null,
): Promise<boolean> {
  if (!(await isEmpty(store))) return false;
  const legacy = fileName ?? (await findLegacyStoreFile());
  if (legacy === null) return false;

  const db = store.db;
  return store.serial(async () => {
    await db.execAsync(`ATTACH DATABASE ${quote(sqlitePath(legacy))} AS legacy`);
    try {
      const tables = new Set(
        (
          await db.getAllAsync<{ name: string }>(
            "SELECT name FROM legacy.sqlite_master WHERE type = 'table'",
          )
        ).map((r) => r.name),
      );
      const statements: string[] = [];
      for (const table of RECORD_TABLES) {
        if (!tables.has(table)) continue;
        const derived = new Set(SEARCH_COLUMNS[table].map((c) => c.column));
        const list = TABLE_COLUMNS[table].filter((c) => !derived.has(c)).join(', ');
        statements.push(`INSERT INTO main.${table} (${list}) SELECT ${list} FROM legacy.${table};`);
      }
      if (tables.has('meta')) {
        const metaCols = await db.getAllAsync<{ name: string }>(
          'SELECT name FROM pragma_table_info(?, ?)',
          ['meta', 'legacy'],
        );
        if (metaCols.some((c) => c.name === 'profile_json')) {
          statements.push(
            'UPDATE main.meta SET profile_json = (SELECT profile_json FROM legacy.meta ' +
              'WHERE profile_json IS NOT NULL LIMIT 1) WHERE id = 1 AND profile_json IS NULL ' +
              'AND EXISTS (SELECT 1 FROM legacy.meta WHERE profile_json IS NOT NULL);',
          );
        }
      }
      if (statements.length === 0) return false;
      try {
        await db.execAsync(`BEGIN IMMEDIATE;\n${statements.join('\n')}`);
        await purgeHidden(db);
        await backfillSearchText(db);
        await db.execAsync('COMMIT;');
      } catch (e) {
        await db.execAsync('ROLLBACK').catch(() => undefined);
        throw e;
      }
      return true;
    } finally {
      await db.execAsync('DETACH DATABASE legacy').catch(() => undefined);
    }
  });
}
