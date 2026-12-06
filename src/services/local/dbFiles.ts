// Store files without SQLite (007 Local Store Safety). Contract: specs/007-store-safety/contracts/
// store-api.md §Local files; classification: research R1 table C1–C9, removal: R2.
//
// The schema version is read from the bytes of the main file and its `-wal`: any SQLite reader of
// a WAL database writes `-shm` (and closing it checkpoints), so only a byte parser can leave a
// newer or unknown store byte-identical. A version is returned only when every existing file is
// explained; anything else is 'unreadable'. File format: sqlite.org/fileformat2 §1.3, §4.
import { Directory, File, Paths } from 'expo-file-system';

import { LocalStoreError } from './db';

export type SchemaVersion = 'absent' | 'unreadable' | { version: number };

/** `null` = the file does not exist; for `journal` / `shm` only existence matters. */
export type StoreFileBytes = {
  main: Uint8Array | null;
  wal: Uint8Array | null;
  journal: Uint8Array | null;
  shm: Uint8Array | null;
};

const MAGIC = 'SQLite format 3\0';
const WAL_HEADER = 32;
const FRAME_HEADER = 24;

const u32 = (b: Uint8Array, o: number) =>
  ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

/** Page size of a well-formed main file whose length is a whole number of pages, else null. */
function mainPageSize(main: Uint8Array): number | null {
  if (main.length < 100) return null;
  for (let i = 0; i < MAGIC.length; i++) if (main[i] !== MAGIC.charCodeAt(i)) return null;
  const raw = (main[16] << 8) | main[17];
  const size = raw === 1 ? 65536 : raw;
  if (size < 512 || size > 65536 || (size & (size - 1)) !== 0) return null;
  return main.length % size === 0 ? size : null;
}

/** WAL checksum over `[from, to)` in the byte order chosen by the header magic. */
function checksum(view: DataView, from: number, to: number, le: boolean, s: [number, number]) {
  let [s0, s1] = s;
  for (let i = from; i < to; i += 8) {
    s0 = (s0 + view.getUint32(i, le) + s1) >>> 0;
    s1 = (s1 + view.getUint32(i + 4, le) + s0) >>> 0;
  }
  return [s0, s1] as [number, number];
}

/**
 * `user_version` after SQLite's own WAL recovery, or null when the WAL header cannot be verified.
 * Frames are read strictly in order; the first incomplete / zero-page / salt- or checksum-
 * mismatched frame ends the log. Only frames up to the last commit before it count.
 */
function versionWithWal(main: Uint8Array, pageSize: number, wal: Uint8Array): number | null {
  if (wal.length < WAL_HEADER) return null;
  const magic = u32(wal, 0);
  if (magic !== 0x377f0682 && magic !== 0x377f0683) return null;
  if (u32(wal, 4) !== 3007000 || u32(wal, 8) !== pageSize) return null;
  const view = new DataView(wal.buffer, wal.byteOffset, wal.byteLength);
  const le = magic === 0x377f0682;
  let sum = checksum(view, 0, 24, le, [0, 0]);
  if (sum[0] !== u32(wal, 24) || sum[1] !== u32(wal, 28)) return null;

  let version = u32(main, 60);
  let uncommitted: number | null = null; // page 1's user_version written since the last commit
  for (let off = WAL_HEADER; off + FRAME_HEADER + pageSize <= wal.length; off += FRAME_HEADER + pageSize) {
    const pgno = u32(wal, off);
    if (pgno === 0 || u32(wal, off + 8) !== u32(wal, 16) || u32(wal, off + 12) !== u32(wal, 20)) break;
    sum = checksum(view, off, off + 8, le, sum);
    sum = checksum(view, off + FRAME_HEADER, off + FRAME_HEADER + pageSize, le, sum);
    if (sum[0] !== u32(wal, off + 16) || sum[1] !== u32(wal, off + 20)) break;
    if (pgno === 1) uncommitted = u32(wal, off + FRAME_HEADER + 60);
    if (u32(wal, off + 4) !== 0 && uncommitted !== null) {
      version = uncommitted;
      uncommitted = null;
    }
  }
  return version;
}

/** Pure classification of the four store files (research R1 C1–C9). Never throws. */
export function schemaVersionFromBytes({ main, wal, journal, shm }: StoreFileBytes): SchemaVersion {
  try {
    if (!main && !wal && !journal && !shm) return 'absent'; // C1
    if (!main || journal) return 'unreadable'; // C2, C3
    if (main.length === 0) return wal && wal.length > 0 ? 'unreadable' : { version: 0 }; // C5, C4
    const pageSize = mainPageSize(main);
    if (pageSize === null) return 'unreadable'; // C6
    if (!wal || wal.length === 0) return { version: u32(main, 60) }; // C7
    const version = versionWithWal(main, pageSize, wal); // C8, C9
    return version === null ? 'unreadable' : { version };
  } catch {
    return 'unreadable';
  }
}

const SUFFIXES = ['', '-wal', '-journal', '-shm'] as const;
const PRESENT = new Uint8Array(0);

/** The main file and its side files in expo-sqlite's default directory (same as IR-1). */
function storeFiles(fileName: string): File[] {
  const dir = new Directory(Paths.document, 'SQLite');
  return SUFFIXES.map((s) => new File(dir, fileName + s));
}

/**
 * Schema version of `fileName` from its files. Writes nothing, creates nothing, opens no SQLite
 * connection; any existence or read error → 'unreadable'.
 */
export async function readSchemaVersion(fileName: string): Promise<SchemaVersion> {
  try {
    const [main, wal, journal, shm] = storeFiles(fileName);
    // ponytail: whole -wal read into memory; bounded by auto-checkpoint (~4 MB default). Read
    // frame by frame if WALs can grow past that.
    return schemaVersionFromBytes({
      main: main.exists ? await main.bytes() : null,
      wal: wal.exists ? await wal.bytes() : null,
      journal: journal.exists ? PRESENT : null,
      shm: shm.exists ? PRESENT : null,
    });
  } catch {
    return 'unreadable';
  }
}

/**
 * Deletes `-wal`, `-journal`, `-shm`, then the main file (each only if it exists) and verifies
 * none is left; a survivor → `LocalStoreError('io')`, so the removal marker stays and the removal
 * is retried at the next start. Never opens the database. Missing = removed.
 */
export async function deleteDbFiles(fileName: string): Promise<void> {
  const [main, ...sideFiles] = storeFiles(fileName);
  const files = [...sideFiles, main];
  try {
    for (const f of files) if (f.exists) f.delete();
    if (files.some((f) => f.exists)) throw new Error('a store file survived removal');
  } catch (e) {
    throw new LocalStoreError('io', e);
  }
}
