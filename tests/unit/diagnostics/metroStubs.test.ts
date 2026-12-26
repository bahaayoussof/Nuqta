// Improvement 10: metro.config.js leaves two big lists out of the bundle. These tests fail when an
// upgrade of Sentry or zod starts to need something that was left out.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

const ROOT = join(__dirname, '../../..');
const PACKAGES = join(ROOT, 'node_modules');
const ATTRIBUTES = '@sentry/conventions/attributes';

/** Every built file of the Sentry packages the app can load (not the CLI, nor the list itself). */
function sentryFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/cli|bundler-plugins/.test(entry.name) || path.endsWith(`@sentry${sep}conventions`))
        return [];
      return sentryFiles(path);
    }
    return /\.(js|mjs|cjs)$/.test(entry.name) ? [path] : [];
  });
}

const stub = Object.fromEntries(
  [
    ...readFileSync(join(ROOT, 'plugins/metro-stubs/sentry-attributes.js'), 'utf8').matchAll(
      /^export const (\w+) = '([^']*)';$/gm,
    ),
  ].map((m) => [m[1], m[2]]),
);

test("the stub holds every name the installed Sentry SDK reads, with the package's own value", () => {
  const used = new Set<string>();
  for (const file of sentryFiles(join(PACKAGES, '@sentry'))) {
    const text = readFileSync(file, 'utf8');
    if (!text.includes(ATTRIBUTES)) continue;
    for (const m of text.matchAll(/(\w+)\s*=\s*require\(['"]([^'"]+)['"]\)/g)) {
      if (m[2] !== ATTRIBUTES) continue;
      for (const use of text.matchAll(new RegExp(`\\b${m[1]}\\.([A-Z]\\w*)`, 'g')))
        used.add(use[1]);
    }
    for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
      if (m[2] !== ATTRIBUTES) continue;
      for (const name of m[1].split(',')) {
        const from = name.trim().split(/\s+as\s+/)[0];
        if (from) used.add(from);
      }
    }
    // Neither the whole list at once nor another way of importing it.
    expect(text).not.toMatch(/\*\s*as\s+\w+\s*from\s*['"]@sentry\/conventions/);
  }
  expect(used.size).toBeGreaterThan(10);
  expect(Object.keys(stub).sort()).toEqual([...used].sort());

  const real = jest.requireActual<Record<string, unknown>>(ATTRIBUTES);
  for (const [name, value] of Object.entries(stub)) expect(value).toBe(real[name]);
});

test('zod still takes its English messages from their own file, not from the full list', () => {
  const schemas = readFileSync(join(PACKAGES, 'zod/v4/classic/schemas.js'), 'utf8');
  expect(schemas).toMatch(/from "\.\.\/locales\/en\.js"/);
  const external = readFileSync(join(PACKAGES, 'zod/v4/classic/external.js'), 'utf8');
  expect(external).toMatch(/export \* as locales from "\.\.\/locales\/index\.js"/);
});

test('nothing in the app reads what was left out', () => {
  const source = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return source(path);
      return /\.tsx?$/.test(entry.name) ? [readFileSync(path, 'utf8')] : [];
    });
  for (const text of source(join(ROOT, 'src'))) {
    expect(text).not.toMatch(/z\.locales|@sentry\/conventions|zod\/(v4\/)?locales/);
  }
});
