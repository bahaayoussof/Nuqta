/**
 * 007 T003: `expo-file-system` (class API) backed by real files, for tests whose expo-sqlite mock
 * also writes real files. `Directory(Paths.document, 'SQLite')` maps to `sqliteDir()` (a getter,
 * so a `jest.mock` factory can run before the test's directory constant exists). Only the members
 * the app uses: `exists`, `bytes()`, `delete()`, `list()`, `name`.
 *
 *   jest.mock('expo-file-system', () =>
 *     jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir));
 *
 * Fault injection through `jest.requireMock('expo-file-system').__faults`: a path matching
 * `exists` / `bytes` / `delete` throws on that call; one matching `survive` ignores `delete()`.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';

export type FsFaults = { exists?: RegExp; bytes?: RegExp; delete?: RegExp; survive?: RegExp };

const DOCUMENT = '<document>';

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
    readonly path: string;
    constructor(...parts: unknown[]) {
      this.path = resolve(parts);
    }
    get name() {
      return path.basename(this.path);
    }
    get exists() {
      fault('exists', this.path);
      return isKind(this.path, false);
    }
    async bytes() {
      fault('bytes', this.path);
      return new Uint8Array(fs.readFileSync(this.path));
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

  return { File, Directory, Paths: { document: { path: DOCUMENT } }, __faults: faults };
}
