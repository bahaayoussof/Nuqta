// 007 T007 (FR-025f, FR-025k, SC-011, research R1 C1–C9): the schema version is read from the
// store files only — real node:sqlite WAL fixtures, byte edits on copies, every returned version
// cross-checked by real SQLite recovering a copy (W12: parser ≠ oracle fails the test). Files are
// SHA-256 identical before/after and no SQLite connection is ever made on them.
import * as SQLite from 'expo-sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { readSchemaVersion, schemaVersionFromBytes, WAL_CHUNK } from '@/services/db/dbFiles';

import {
  buildRollbackJournal,
  buildWalBase,
  commitRanges,
  flipByte,
  oracleVersion,
  rechecksumWalHeader,
  setU32,
  sha256Files,
  stage,
  type StoreFiles,
  u32,
} from '../../helpers/walFixtures';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-schema-'));
const work = mkdtempSync(join(tmpdir(), 'nuqta-schema-work-'));

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn() }));
jest.mock('expo-file-system', () =>
  jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir),
);

type Faults = { exists?: RegExp; bytes?: RegExp };
const faults = (): Faults => jest.requireMock('expo-file-system').__faults;

let fx: ReturnType<typeof buildWalBase>;
let rollback: ReturnType<typeof buildRollbackJournal>;
let ranges: ReturnType<typeof commitRanges>;

beforeAll(() => {
  fx = buildWalBase(join(work, 'wal'));
  rollback = buildRollbackJournal(join(work, 'rollback'));
  ranges = commitRanges(fx.afterA.wal, fx.afterAB.wal, fx.pageSize);
});
afterEach(() => {
  delete faults().exists;
  delete faults().bytes;
});
afterAll(() => {
  expect(SQLite.openDatabaseAsync).not.toHaveBeenCalled();
  expect(SQLite.deleteDatabaseAsync).not.toHaveBeenCalled();
  rmSync(mockDir, { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true });
});

const EMPTY = new Uint8Array(0);
const ab = () => fx.afterAB;
const wal = () => fx.afterAB.wal;
const frameAt = (list: 'a' | 'b', i: number) => ranges[list].at(i)!;

test('fixture shape: A and B span several frames, each ends in its commit frame', () => {
  expect(u32(fx.afterAB.main, 60)).toBe(2); // main header still at 2: A and B live in the WAL only
  expect(ranges.a.length).toBeGreaterThanOrEqual(2);
  expect(ranges.b.length).toBeGreaterThanOrEqual(3);
  for (const r of [ranges.a, ranges.b]) {
    expect(r.at(-1)!.commit).toBe(true);
    expect(r.slice(0, -1).every((f) => !f.commit)).toBe(true);
  }
  expect(fx.staleTail.wal.length).toBe(fx.afterAB.wal.length); // W10: old generation still behind
  expect(rollback.journal.length).toBeGreaterThan(0);
});

type Expected = 'absent' | 'unreadable' | number;
const cases: [string, () => StoreFiles, Expected][] = [
  ['W1 A and B committed', () => ab(), 4],
  ['W2 only A committed', () => fx.afterA, 3],
  [
    'W3 B commit frame cut off',
    () => ({ ...ab(), wal: wal().slice(0, frameAt('b', -1).offset) }),
    3,
  ],
  [
    'W4 truncated mid-frame inside B',
    () => ({ ...ab(), wal: wal().slice(0, frameAt('b', 1).offset + 100) }),
    3,
  ],
  [
    'W5 checksum mismatch in a non-commit frame of B',
    () => ({ ...ab(), wal: flipByte(wal(), frameAt('b', -2).offset + 16) }),
    3,
  ],
  [
    'W6 checksum mismatch in a frame of A, B intact',
    () => ({ ...ab(), wal: flipByte(wal(), frameAt('a', 1).offset + 16) }),
    2,
  ],
  [
    'W7 checksum mismatch in the first frame',
    () => ({ ...ab(), wal: flipByte(wal(), frameAt('a', 0).offset + 20) }),
    2,
  ],
  [
    'W8 bad first frame of B (page bytes)',
    () => ({ ...ab(), wal: flipByte(wal(), frameAt('b', 0).offset + 24 + 200) }),
    3,
  ],
  [
    'W9 salt mismatch in a frame of A',
    () => {
      const off = frameAt('a', 1).offset + 8;
      return { ...ab(), wal: setU32(wal(), off, u32(wal(), off) + 1) };
    },
    2,
  ],
  ['W10 stale-salt tail after RESTART', () => fx.staleTail, 5],
  ['W11 header checksum flipped', () => ({ ...ab(), wal: flipByte(wal(), 24) }), 'unreadable'],
  [
    'W11 bad magic',
    () => ({ ...ab(), wal: rechecksumWalHeader(setU32(wal(), 0, 0x12345678)) }),
    'unreadable',
  ],
  [
    'W11 wrong format version',
    () => ({ ...ab(), wal: rechecksumWalHeader(setU32(wal(), 4, 3007001)) }),
    'unreadable',
  ],
  ['W11 header shorter than 32 bytes', () => ({ ...ab(), wal: wal().slice(0, 20) }), 'unreadable'],
  [
    'W11 page size ≠ main',
    () => ({ ...ab(), wal: rechecksumWalHeader(setU32(wal(), 8, fx.pageSize * 2)) }),
    'unreadable',
  ],
  ['J1 main + 0-byte -journal', () => ({ main: ab().main, journal: EMPTY }), 'unreadable'],
  ['J2 main + non-empty -journal (real rollback transaction)', () => rollback, 'unreadable'],
  ['J3 main + valid WAL + -journal', () => ({ ...ab(), journal: EMPTY }), 'unreadable'],
  ['J4 -journal without main', () => ({ journal: rollback.journal }), 'unreadable'],
  ['-wal without main', () => ({ wal: wal() }), 'unreadable'],
  ['-shm without main', () => ({ shm: ab().shm ?? new Uint8Array(32768) }), 'unreadable'],
  ['main truncated (50 bytes)', () => ({ main: ab().main.slice(0, 50) }), 'unreadable'],
  ['main partial page', () => ({ main: ab().main.slice(0, fx.pageSize + 100) }), 'unreadable'],
  ['main bad magic', () => ({ main: flipByte(ab().main, 0) }), 'unreadable'],
  [
    'main invalid page size',
    () => {
      const main = ab().main.slice();
      main[16] = 0x03; // 1000
      main[17] = 0xe8;
      return { main };
    },
    'unreadable',
  ],
  ['0-byte main + non-empty -wal', () => ({ main: EMPTY, wal: wal() }), 'unreadable'],
  ['0-byte main alone', () => ({ main: EMPTY }), 0],
  ['0-byte main + 0-byte -wal', () => ({ main: EMPTY, wal: EMPTY }), 0],
  ['valid main alone', () => ({ main: ab().main }), 2],
  ['valid main + 0-byte -wal', () => ({ main: ab().main, wal: EMPTY }), 2],
  [
    'main + -shm only (shm ignored)',
    () => ({ main: ab().main, shm: ab().shm ?? new Uint8Array(32768) }),
    2,
  ],
  ['no file at all', () => ({}), 'absent'],
];

test.each(cases)('%s', async (label, build, expected) => {
  const name = `case-${label.replace(/[^a-z0-9]+/gi, '-')}.db`;
  const base = join(mockDir, name);
  const files = build();
  stage(mockDir, name, files);
  const before = sha256Files(base);

  const fromFiles = await readSchemaVersion(name);
  const fromBytes = schemaVersionFromBytes({
    main: files.main ?? null,
    wal: files.wal ?? null,
    journal: files.journal ?? null,
    shm: files.shm ?? null,
  });

  const want = typeof expected === 'number' ? { version: expected } : expected;
  expect(fromBytes).toEqual(want);
  expect(fromFiles).toEqual(want);
  expect(sha256Files(base)).toEqual(before);
  // Differential oracle (W12): real SQLite must recover exactly the version the parser returned.
  if (typeof expected === 'number') expect(oracleVersion(base)).toBe(expected);
  expect(sha256Files(base)).toEqual(before);
});

test.each([
  ['existence check of -journal', { exists: /-journal$/ }],
  ['read of -wal', { bytes: /-wal$/ }],
  ['read of main', { bytes: /\.db$/ }],
])('injected failure on %s → unreadable, files untouched', async (_label, fault) => {
  const name = 'case-fault.db';
  stage(mockDir, name, ab());
  const before = sha256Files(join(mockDir, name));
  Object.assign(faults(), fault);
  expect(await readSchemaVersion(name)).toBe('unreadable');
  expect(sha256Files(join(mockDir, name))).toEqual(before);
});

/** A store whose -wal is several chunks long: 100 commits, `user_version` 1 to 100. */
function longWal(): StoreFiles {
  const base = join(work, `long-${Math.random()}.db`);
  const db = new DatabaseSync(base);
  try {
    db.exec(`PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;
      CREATE TABLE t (id INTEGER PRIMARY KEY, x BLOB);
      PRAGMA wal_checkpoint(TRUNCATE);`);
    for (let v = 1; v <= 100; v++)
      db.exec(`BEGIN; INSERT INTO t (x) VALUES (randomblob(8000));
        PRAGMA user_version = ${v}; COMMIT;`);
    // Plain arrays, not Node Buffers, as the phone gives them.
    return {
      main: new Uint8Array(readFileSync(base)),
      wal: new Uint8Array(readFileSync(`${base}-wal`)),
    };
  } finally {
    db.close();
  }
}

test('a -wal longer than one read is followed to its last commit, piece by piece', async () => {
  const files = longWal();
  expect(files.wal!.length).toBeGreaterThan(3 * WAL_CHUNK);
  const name = 'case-long-wal.db';
  stage(mockDir, name, files);
  const { File } = jest.requireMock('expo-file-system');
  const open = File.prototype.open;
  const sizes: number[] = [];
  let cut = Infinity;
  const spy = jest.spyOn(File.prototype, 'open').mockImplementation(function (
    this: unknown,
    mode: unknown,
  ) {
    const handle = open.call(this, mode);
    return {
      ...handle,
      readBytesSync: (n: number) => {
        sizes.push(n);
        return handle.readBytesSync(sizes.length > cut ? 0 : n);
      },
    };
  });
  try {
    expect(await readSchemaVersion(name)).toEqual({ version: 100 });
    expect(Math.max(...sizes)).toBeLessThanOrEqual(WAL_CHUNK);
    // A read that stops short of the file's size is a failed read, never an older version.
    sizes.length = 0;
    cut = 4;
    expect(await readSchemaVersion(name)).toBe('unreadable');
  } finally {
    spy.mockRestore();
  }
});

test('schemaVersionFromBytes never throws on garbage', () => {
  const junk = new Uint8Array(4096 + 32).fill(0xab);
  expect(schemaVersionFromBytes({ main: ab().main, wal: junk, journal: null, shm: null })).toBe(
    'unreadable',
  );
  expect(schemaVersionFromBytes({ main: junk, wal: null, journal: null, shm: null })).toBe(
    'unreadable',
  );
});

test('reads only the 100-byte header of the main file, never its pages', async () => {
  // A large store: the valid main file followed by 1,000 more pages (about 4 MB at 4 KiB pages).
  const main = new Uint8Array(ab().main.length + 1000 * fx.pageSize);
  main.set(ab().main);
  const name = 'case-large-main.db';
  stage(mockDir, name, { main, wal: wal() });
  const { File } = jest.requireMock('expo-file-system');
  const bytes = jest.spyOn(File.prototype, 'bytes');
  const open = jest.spyOn(File.prototype, 'open');
  try {
    expect(await readSchemaVersion(name)).toEqual({ version: 4 });
    const read = (spy: jest.SpyInstance) =>
      spy.mock.contexts.map((file) => (file as { name: string }).name);
    expect(read(bytes)).toEqual([]); // neither file is loaded whole
    expect(read(open)).toEqual([name, `${name}-wal`]);
  } finally {
    bytes.mockRestore();
    open.mockRestore();
  }
});
