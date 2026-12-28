// Store files without SQLite (007 Local Store Safety). Contract: specs/007-store-safety/contracts/
// store-api.md §Local files; classification: research R1 table C1–C9, removal: R2.
//
// The schema version is read from the bytes of the main file and its `-wal`: any SQLite reader of
// a WAL database writes `-shm` (and closing it checkpoints), so only a byte parser can leave a
// newer or unknown store byte-identical. A version is returned only when every existing file is
// explained; anything else is 'unreadable'. File format: sqlite.org/fileformat2 §1.3, §4.
import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { withSystemScreen } from '@/lib/systemScreen';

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
/** How much of the -wal is read at once, so a large one is never in memory whole. */
export const WAL_CHUNK = 256 * 1024;

/** The -wal, read front to back: each call gives the next `length` bytes, fewer only at its end. */
type WalSource = { length: number; read: (length: number) => Uint8Array };

const walFromBytes = (bytes: Uint8Array): WalSource => {
  let at = 0;
  return {
    length: bytes.length,
    read: (length) => bytes.subarray(at, (at += length)),
  };
};

const u32 = (b: Uint8Array, o: number) =>
  ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

/** The main file's 100-byte header (sqlite.org/fileformat2 §1.3) and its length in bytes. */
type MainHeader = { header: Uint8Array; length: number };

const HEADER = 100;

/** Page size of a well-formed main file whose length is a whole number of pages, else null. */
function mainPageSize({ header, length }: MainHeader): number | null {
  if (length < HEADER || header.length < HEADER) return null;
  for (let i = 0; i < MAGIC.length; i++) if (header[i] !== MAGIC.charCodeAt(i)) return null;
  const raw = (header[16] << 8) | header[17];
  const size = raw === 1 ? 65536 : raw;
  if (size < 512 || size > 65536 || (size & (size - 1)) !== 0) return null;
  return length % size === 0 ? size : null;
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
function versionWithWal(main: Uint8Array, pageSize: number, wal: WalSource): number | null {
  if (wal.length < WAL_HEADER) return null;
  const header = wal.read(WAL_HEADER);
  if (header.length < WAL_HEADER) return null;
  const magic = u32(header, 0);
  if (magic !== 0x377f0682 && magic !== 0x377f0683) return null;
  if (u32(header, 4) !== 3007000 || u32(header, 8) !== pageSize) return null;
  const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const le = magic === 0x377f0682;
  let sum = checksum(view(header), 0, 24, le, [0, 0]);
  if (sum[0] !== u32(header, 24) || sum[1] !== u32(header, 28)) return null;

  let version = u32(main, 60);
  let uncommitted: number | null = null; // page 1's user_version written since the last commit
  const frame = FRAME_HEADER + pageSize;
  const framesPerChunk = Math.max(1, Math.floor(WAL_CHUNK / frame));
  let left = Math.floor((wal.length - WAL_HEADER) / frame); // whole frames only
  while (left > 0) {
    const frames = Math.min(left, framesPerChunk);
    const chunk = wal.read(frames * frame);
    // Less than the file's size says is there: a failed read, not the end of the log.
    if (chunk.length < frames * frame) return null;
    const chunkView = view(chunk);
    for (let off = 0; off < chunk.length; off += frame) {
      const pgno = u32(chunk, off);
      if (
        pgno === 0 ||
        u32(chunk, off + 8) !== u32(header, 16) ||
        u32(chunk, off + 12) !== u32(header, 20)
      )
        return version;
      sum = checksum(chunkView, off, off + 8, le, sum);
      sum = checksum(chunkView, off + FRAME_HEADER, off + frame, le, sum);
      if (sum[0] !== u32(chunk, off + 16) || sum[1] !== u32(chunk, off + 20)) return version;
      if (pgno === 1) uncommitted = u32(chunk, off + FRAME_HEADER + 60);
      if (u32(chunk, off + 4) !== 0 && uncommitted !== null) {
        version = uncommitted;
        uncommitted = null;
      }
    }
    left -= frames;
  }
  return version;
}

/**
 * Classification of the four store files (research R1 C1–C9) from the main file's header and
 * length — nothing past byte 100 of the main file is ever looked at. Never throws.
 */
function classify(
  main: MainHeader | null,
  { wal, journal, shm }: { wal: WalSource | null } & Pick<StoreFileBytes, 'journal' | 'shm'>,
): SchemaVersion {
  try {
    if (!main && !wal && !journal && !shm) return 'absent'; // C1
    if (!main || journal) return 'unreadable'; // C2, C3
    if (main.length === 0) return wal && wal.length > 0 ? 'unreadable' : { version: 0 }; // C5, C4
    const pageSize = mainPageSize(main);
    if (pageSize === null) return 'unreadable'; // C6
    if (!wal || wal.length === 0) return { version: u32(main.header, 60) }; // C7
    const version = versionWithWal(main.header, pageSize, wal); // C8, C9
    return version === null ? 'unreadable' : { version };
  } catch {
    return 'unreadable';
  }
}

/** Pure classification of the four store files (research R1 C1–C9). Never throws. */
export function schemaVersionFromBytes({ main, ...rest }: StoreFileBytes): SchemaVersion {
  const { wal } = rest;
  return classify(main && { header: main.subarray(0, HEADER), length: main.length }, {
    ...rest,
    wal: wal && walFromBytes(wal),
  });
}

/**
 * The main file's header and length without reading the rest of it: the store's pages (its
 * records) are never loaded into memory just to learn the schema version. Opened read-only. A
 * reported length of 0 is read in full instead, because `size` is also 0 for a file that cannot
 * be read — a read failure must stay 'unreadable', never become an empty file (C4).
 */
async function readMainHeader(file: File): Promise<MainHeader> {
  const length = file.size;
  if (length === 0) {
    const bytes = await file.bytes();
    return { header: bytes.subarray(0, HEADER), length: bytes.length };
  }
  const handle = file.open(FileMode.ReadOnly);
  try {
    return { header: await handle.readBytes(Math.min(HEADER, length)), length };
  } finally {
    handle.close();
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
  let handle: ReturnType<File['open']> | null = null;
  try {
    const [main, wal, journal, shm] = storeFiles(fileName);
    const header = main.exists ? await readMainHeader(main) : null;
    let source: WalSource | null = null;
    if (wal.exists) {
      const length = wal.size;
      // As for the main file: a size of 0 may also be a file that cannot be read, so read it.
      if (length === 0) source = walFromBytes(await wal.bytes());
      else {
        const open = wal.open(FileMode.ReadOnly);
        handle = open;
        source = { length, read: (n) => open.readBytesSync(n) };
      }
    }
    return classify(header, {
      wal: source,
      journal: journal.exists ? PRESENT : null,
      shm: shm.exists ? PRESENT : null,
    });
  } catch {
    return 'unreadable';
  } finally {
    handle?.close();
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

/** A store file in expo-sqlite's default directory. */
export function storeFile(fileName: string): File {
  return new File(new Directory(Paths.document, 'SQLite'), fileName);
}

/** Path SQLite takes in `VACUUM INTO` / `ATTACH` for a store file. */
export function sqlitePath(fileName: string): string {
  return decodeURIComponent(storeFile(fileName).uri.replace(/^file:\/\//, ''));
}

const BROKEN_RE = /^nuqta\.broken-\d+\.db$/;

/** The kept files of stores that did not open (`keepBrokenStore`). */
export function brokenStoreFiles(): string[] {
  try {
    const dir = new Directory(Paths.document, 'SQLite');
    if (!dir.exists) return [];
    return dir
      .list()
      .map((entry) => entry.name)
      .filter((name) => BROKEN_RE.test(name));
  } catch {
    return [];
  }
}

/**
 * Copies a store that does not open, side files too, to `nuqta.broken-<time>.db`, before a restore
 * takes its place: its records may still be saved from it later. A file that cannot even be read
 * is left out; a copy that cannot be written stops the restore.
 */
export async function keepBrokenStore(fileName: string, now = Date.now()): Promise<void> {
  const files = storeFiles(fileName);
  const kept = storeFiles(`nuqta.broken-${now}.db`);
  for (const [i, file] of files.entries()) {
    const bytes = await readOrNull(file);
    if (bytes !== null) await kept[i].write(bytes);
  }
}

async function readOrNull(file: File): Promise<Uint8Array | null> {
  try {
    return file.exists ? await file.bytes() : null;
  } catch {
    return null;
  }
}

/**
 * Copies the store's files into a folder the user picks ("Save a copy of the file"). False when
 * they closed the folder picker.
 */
export async function exportStoreFiles(fileName: string): Promise<boolean> {
  const folder = await withSystemScreen(() => Directory.pickDirectoryAsync()).catch(() => null);
  if (folder === null) return false;
  let saved = 0;
  for (const file of storeFiles(fileName)) {
    const bytes = await readOrNull(file);
    if (bytes === null) continue;
    await folder.createFile(file.name, 'application/octet-stream').write(bytes);
    saved += 1;
  }
  if (saved === 0) throw new LocalStoreError('unreadable');
  return true;
}

/** Suffix of a validated restore waiting to replace the store (the swap's commit point). */
export const NEXT_SUFFIX = '.next';

/**
 * Finishes a restore that was stopped between its commit point and the reopen: `<file>.next`
 * holds the validated backup, so the old store files go and it takes their place. No-op otherwise.
 */
export function finishPendingSwap(fileName: string): Promise<void> {
  // One swap per file at a time: a second one started meanwhile would see `.next` still there,
  // delete the store file the first had just moved in, and then fail to move.
  const running = swapping.get(fileName);
  if (running) return running;
  const run = swap(fileName).finally(() => swapping.delete(fileName));
  swapping.set(fileName, run);
  return run;
}

const swapping = new Map<string, Promise<void>>();

async function swap(fileName: string): Promise<void> {
  const next = storeFile(fileName + NEXT_SUFFIX);
  if (!next.exists) return;
  await deleteDbFiles(fileName);
  try {
    // An async native call: awaited, so the store opens only once the restored file is in
    // place (unawaited, a second swap deleted the moved file and the store opened empty).
    await next.move(storeFile(fileName));
  } catch (e) {
    throw new LocalStoreError('io', e);
  }
}
