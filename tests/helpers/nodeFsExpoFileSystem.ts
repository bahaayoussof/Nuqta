/**
 * 007 T003: `expo-file-system` (class API) backed by real files, for tests whose expo-sqlite mock
 * also writes real files. `Directory(Paths.document, 'SQLite')` maps to `sqliteDir()` (a getter,
 * so a `jest.mock` factory can run before the test's directory constant exists). Only the members
 * the app uses: `exists`, `size`, `bytes()`, `open()` (read-only handle: `readBytes`, `close`),
 * `delete()`, `list()`, `name`, and for backups `uri`, `md5`, `write(bytes)`, `move(file)`.
 *
 *   jest.mock('expo-file-system', () =>
 *     jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir));
 *
 * Fault injection through `jest.requireMock('expo-file-system').__faults`: a path matching
 * `exists` / `bytes` / `delete` throws on that call (`bytes` also covers `open()`, the other way to
 * read a file's bytes); one matching `survive` ignores `delete()`.
 */
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

export type FsFaults = { exists?: RegExp; bytes?: RegExp; delete?: RegExp; survive?: RegExp };

const DOCUMENT = '<document>';

/** The two `FileMode` values the app may pass (expo-file-system's enum values). */
const FileMode = { ReadOnly: 'r', ReadWrite: 'rw' } as const;

export function nodeFsExpoFileSystem(sqliteDir: () => string) {
  const faults: FsFaults = {};
  const sqliteRoot = path.join(DOCUMENT, 'SQLite');

  const resolve = (parts: unknown[]): string => {
    const joined = path.join(
      ...parts.map((p) => (typeof p === 'string' ? p : (p as { path: string }).path)),
    );
    return joined.startsWith(sqliteRoot) ? sqliteDir() + joined.slice(sqliteRoot.length) : joined;
  };
  const fault = (op: 'exists' | 'bytes' | 'delete', p: string) => {
    if (faults[op]?.test(p)) throw new Error(`injected ${op} failure: ${p}`);
  };
  const isKind = (p: string, dir: boolean) =>
    fs.existsSync(p) && fs.statSync(p).isDirectory() === dir;

  class File {
    path: string;
    constructor(...parts: unknown[]) {
      this.path = resolve(parts);
    }
    get uri() {
      return `file://${encodeURI(this.path)}`;
    }
    get md5() {
      return isKind(this.path, false)
        ? createHash('md5').update(fs.readFileSync(this.path)).digest('hex')
        : null;
    }
    /**
     * Like expo-file-system 58: an async native call that creates the file on a later turn. It
     * rejects when something else created that file in between, which is what a caller that does
     * not await it gets (on the phone, a restore that did this opened an empty database).
     */
    write(bytes: Uint8Array): Promise<void> {
      const existed = fs.existsSync(this.path);
      return new Promise((resolve, reject) => {
        setImmediate(() => {
          try {
            if (!existed && fs.existsSync(this.path))
              throw new Error('Unable to create file or directory: it already exists');
            fs.writeFileSync(this.path, bytes);
            resolve();
          } catch (e) {
            reject(e);
          }
        });
      });
    }
    /**
     * Like expo-file-system 57: an async native call. The rename happens on a later turn and the
     * returned promise settles then, so a caller that does not await it sees the file not moved
     * yet (on the phone, a restore that did this replaced the store with an empty one). Fails
     * when the source is gone or the destination exists; the file then points there.
     */
    move(to: { path: string }): Promise<void> {
      return new Promise((resolve, reject) => {
        setImmediate(() => {
          try {
            if (!fs.existsSync(this.path)) throw new Error(`NoSuchFileException: ${this.path}`);
            if (fs.existsSync(to.path)) throw new Error(`destination exists: ${to.path}`);
            fs.renameSync(this.path, to.path);
            this.path = to.path;
            resolve();
          } catch (e) {
            reject(e);
          }
        });
      });
    }
    get name() {
      return path.basename(this.path);
    }
    get exists() {
      fault('exists', this.path);
      return isKind(this.path, false);
    }
    /** Like expo-file-system: 0 when the file does not exist or cannot be read. */
    get size() {
      try {
        return fs.statSync(this.path).size;
      } catch {
        return 0;
      }
    }
    async bytes() {
      fault('bytes', this.path);
      return new Uint8Array(fs.readFileSync(this.path));
    }
    open(mode?: string) {
      fault('bytes', this.path);
      if (mode !== FileMode.ReadOnly)
        throw new Error(`only read-only handles are supported: ${mode}`);
      const fd = fs.openSync(this.path, 'r');
      let offset = 0;
      return {
        readBytes(length: number) {
          const buffer = Buffer.alloc(length);
          const read = fs.readSync(fd, buffer, 0, length, offset);
          offset += read;
          return new Uint8Array(buffer.subarray(0, read));
        },
        close() {
          fs.closeSync(fd);
        },
      };
    }
    delete() {
      fault('delete', this.path);
      if (faults.survive?.test(this.path)) return;
      fs.rmSync(this.path);
    }
  }

  class Directory {
    readonly path: string;
    constructor(...parts: unknown[]) {
      this.path = resolve(parts);
    }
    get name() {
      return path.basename(this.path);
    }
    get exists() {
      fault('exists', this.path);
      return isKind(this.path, true);
    }
    list() {
      return fs.readdirSync(this.path).map((n) => {
        const full = path.join(this.path, n);
        return isKind(full, true) ? new Directory(full) : new File(full);
      });
    }
  }

  return { File, Directory, FileMode, Paths: { document: { path: DOCUMENT } }, __faults: faults };
}
