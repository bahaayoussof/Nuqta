/**
 * 007 T003: real SQLite store files for the schema-detection tests (quickstart §1). Stores are
 * written by `node:sqlite` in WAL mode with `wal_autocheckpoint = 0`; their bytes are read while
 * the writer is still open, so committed transactions exist only in the `-wal`. Case variants are
 * byte edits on copies. `oracleVersion` lets real SQLite recover a *copy* and report its
 * `user_version` (the differential oracle of research R1).
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SUFFIXES = ['', '-wal', '-journal', '-shm'] as const;
export type StoreFiles = {
  main?: Uint8Array | null;
  wal?: Uint8Array | null;
  journal?: Uint8Array | null;
  shm?: Uint8Array | null;
};

const WAL_HEADER = 32;
const FRAME_HEADER = 24;

const read = (p: string) => (existsSync(p) ? new Uint8Array(readFileSync(p)) : null);
const snapshot = (base: string) => ({
  main: read(base)!,
  wal: read(`${base}-wal`)!,
  shm: read(`${base}-shm`),
});

/** Rows large enough that each commit spans several WAL frames. */
const commit = (db: DatabaseSync, version: number) =>
  db.exec(`BEGIN;
    INSERT INTO t (x) SELECT randomblob(1500) FROM (SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4);
    PRAGMA user_version = ${version};
    COMMIT;`);

/**
 * Detection base fixture: main file at `user_version = 2`, WAL commit A (= 3) then WAL commit B
 * (= 4). `afterA` = files as they were after A (W2); `afterAB` = after B (W1, edits W3–W9, W11).
 * `staleTail` = after B, `wal_checkpoint(RESTART)`, then one short commit (= 5) written over the
 * front of the longer old WAL (W10).
 */
export function buildWalBase(workDir: string) {
  mkdirSync(workDir, { recursive: true });
  const base = join(workDir, 'base.db');
  const db = new DatabaseSync(base);
  try {
    db.exec(`PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;
      CREATE TABLE t (id INTEGER PRIMARY KEY, x BLOB);
      INSERT INTO t (x) VALUES (randomblob(100));
      PRAGMA user_version = 2;
      PRAGMA wal_checkpoint(TRUNCATE);`);
    commit(db, 3);
    const afterA = snapshot(base);
    commit(db, 4);
    const afterAB = snapshot(base);
    db.exec('PRAGMA wal_checkpoint(RESTART); PRAGMA user_version = 5;');
    const staleTail = snapshot(base);
    const pageSize = Number(
      (db.prepare('PRAGMA page_size').get() as { page_size: number }).page_size,
    );
    return { afterA, afterAB, staleTail, pageSize };
  } finally {
    db.close();
  }
}

/** A rollback-mode store with its non-empty `-journal`, read while the transaction is open (J2). */
export function buildRollbackJournal(workDir: string) {
  mkdirSync(workDir, { recursive: true });
  const base = join(workDir, 'rollback.db');
  const db = new DatabaseSync(base);
  try {
    db.exec(`PRAGMA journal_mode = DELETE;
      CREATE TABLE t (id INTEGER PRIMARY KEY, x BLOB);
      INSERT INTO t (x) VALUES (randomblob(1500)), (randomblob(1500));
      PRAGMA user_version = 1;
      BEGIN; UPDATE t SET x = randomblob(1500); PRAGMA user_version = 9;`);
    const files = { main: read(base)!, journal: read(`${base}-journal`)! };
    db.exec('ROLLBACK');
    return files;
  } finally {
    db.close();
  }
}

/** Frames of a WAL: offset, page number, commit flag (database size after commit ≠ 0). */
export function walFrames(wal: Uint8Array, pageSize: number) {
  const size = FRAME_HEADER + pageSize;
  const frames: { offset: number; pgno: number; commit: boolean }[] = [];
  for (let off = WAL_HEADER; off + size <= wal.length; off += size) {
    frames.push({ offset: off, pgno: u32(wal, off), commit: u32(wal, off + 4) !== 0 });
  }
  return frames;
}

/** Commit A and B frame ranges of the base fixture (`afterAB`), from A's frame count. */
export function commitRanges(afterA: Uint8Array, afterAB: Uint8Array, pageSize: number) {
  const a = walFrames(afterA, pageSize);
  const all = walFrames(afterAB, pageSize);
  return { a: all.slice(0, a.length), b: all.slice(a.length) };
}

export const u32 = (b: Uint8Array, o: number) =>
  ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export function setU32(bytes: Uint8Array, offset: number, value: number): Uint8Array {
  const out = bytes.slice();
  new DataView(out.buffer).setUint32(offset, value >>> 0);
  return out;
}

export function flipByte(bytes: Uint8Array, offset: number): Uint8Array {
  const out = bytes.slice();
  out[offset] ^= 0xff;
  return out;
}

/** Recomputes the WAL header checksum, so a single header field edit is isolated (W11). */
export function rechecksumWalHeader(wal: Uint8Array): Uint8Array {
  const littleEndian = (u32(wal, 0) & 1) === 0;
  const view = new DataView(wal.buffer, wal.byteOffset);
  let s0 = 0;
  let s1 = 0;
  for (let i = 0; i < 24; i += 8) {
    s0 = (s0 + view.getUint32(i, littleEndian) + s1) >>> 0;
    s1 = (s1 + view.getUint32(i + 4, littleEndian) + s0) >>> 0;
  }
  return setU32(setU32(wal, 24, s0), 28, s1);
}

/** Writes the given files as `<dir>/<name>` + suffixes; `null` / omitted = file does not exist. */
export function stage(dir: string, name: string, files: StoreFiles) {
  const parts = [files.main, files.wal, files.journal, files.shm];
  SUFFIXES.forEach((suffix, i) => {
    const p = join(dir, name + suffix);
    rmSync(p, { force: true });
    if (parts[i]) writeFileSync(p, parts[i]!);
  });
}

/** SHA-256 of the main file and its three side files (`null` = absent). */
export function sha256Files(basePath: string): Record<string, string | null> {
  return Object.fromEntries(
    SUFFIXES.map((s) => {
      const bytes = read(basePath + s);
      return [s || 'main', bytes && createHash('sha256').update(bytes).digest('hex')];
    }),
  );
}

/** Real SQLite opens a copy of main + `-wal`, runs its own WAL recovery, reports `user_version`. */
export function oracleVersion(basePath: string): number {
  const dir = mkdtempSync(join(tmpdir(), 'nuqta-oracle-'));
  const copy = join(dir, 'copy.db');
  try {
    copyFileSync(basePath, copy);
    if (existsSync(`${basePath}-wal`)) copyFileSync(`${basePath}-wal`, `${copy}-wal`);
    const db = new DatabaseSync(copy);
    try {
      return Number(
        (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
      );
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
