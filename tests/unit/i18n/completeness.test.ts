/**
 * 011 FR-020–FR-022 (research R7): nothing half-translated. A missing or empty text, or a key the
 * code uses that either language lacks, fails here with its name (no silent fallback at runtime:
 * `fallbackLng: false`).
 *
 * Prove it fails: delete any key from one locale file (e.g. `settings.json` → `rows.language`) and
 * run this file → (1) and (2) name `settings:rows.language`. Add `t(\`foo.${x}\`)` anywhere → (3)
 * names its file and line.
 *
 * Keys passed as variables (`t(errorKey)`) are covered where their values are literals: schema
 * messages (2b) and namespaced `'ns:key'` strings (2c); the rest rely on their own screen tests.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { OCCASION_TYPES } from '@/types/occasions';
import {
  COLUMN_TARGETS,
  COLUMN_TYPES,
  ITEM_ISSUES,
  REVIEW_GROUPS,
} from '@/features/sheetImport/plan';

const ROOT = join(__dirname, '../../..');
const SRC = join(ROOT, 'src');
const NAMESPACES = [
  'backup',
  'common',
  'persons',
  'occasions',
  'transactions',
  'home',
  'settings',
  'changelog',
];
const LANGS = ['ar', 'en'] as const;

type Tree = { [k: string]: unknown };
const flatten = (obj: Tree, prefix = ''): Record<string, unknown> =>
  Object.entries(obj).reduce<Record<string, unknown>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? { ...acc, ...flatten(v as Tree, key) }
      : { ...acc, [key]: v };
  }, {});

const locale = (lang: string, ns: string) =>
  flatten(JSON.parse(readFileSync(join(SRC, 'i18n/locales', lang, `${ns}.json`), 'utf8')) as Tree);
const keys = Object.fromEntries(
  LANGS.map((lang) => [lang, Object.fromEntries(NAMESPACES.map((ns) => [ns, locale(lang, ns)]))]),
) as Record<(typeof LANGS)[number], Record<string, Record<string, unknown>>>;

/** `ns:a.b` exists in a language as a leaf or as a group (returnObjects). */
const has = (lang: (typeof LANGS)[number], full: string) => {
  const [ns, key] = full.split(':');
  const table = keys[lang][ns];
  return !!table && (key in table || Object.keys(table).some((k) => k.startsWith(`${key}.`)));
};
const missingIn = (full: string) => LANGS.filter((lang) => !has(lang, full));

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
const files = sourceFiles(SRC).map((path) => ({
  path,
  rel: relative(ROOT, path).replace(/\\/g, '/'),
  text: readFileSync(path, 'utf8'),
}));
const lineOf = (text: string, index: number) => text.slice(0, index).split('\n').length;

/** `const { t } = useTranslation('ns')` / `{ t: tSync }` / `useTranslation()` (default 'common'). */
function hooks(text: string) {
  const found: { name: string; ns: string; at: number }[] = [];
  for (const m of text.matchAll(/const\s*\{([^}]*)\}\s*=\s*useTranslation\(([^)]*)\)/g)) {
    const ns = /['"](\w+)['"]/.exec(m[2])?.[1] ?? 'common';
    for (const part of m[1].split(',')) {
      const [from, alias] = part.split(':').map((s) => s.trim());
      if (from === 't') found.push({ name: alias ?? 't', ns, at: m.index ?? 0 });
    }
  }
  return found;
}

/** Namespace of a call: explicit `ns:` prefix → the nearest hook declaring that name → 'common'. */
function resolve(text: string, fn: string, key: string, at: number) {
  if (/^\w+:/.test(key)) return key;
  if (fn === 'i18n.t') return `common:${key}`;
  const decls = hooks(text).filter((h) => h.name === fn);
  const before = decls.filter((h) => h.at < at).pop();
  return `${(before ?? decls[0])?.ns ?? 'common'}:${key}`;
}

const values = (...v: readonly string[]) => [...v];
/**
 * Every `t(\`…${…}…\`)` site, as `ns:pattern` (`*` for the interpolation), with every value the
 * code can put there (from the TS unions / arrays named in the comment).
 */
const TEMPLATES: Record<string, string[]> = {
  'common:add.*': values('transaction', 'person', 'occasion'), // Home ADDS
  'occasions:types.*': values(...OCCASION_TYPES),
  'occasions:row.transactions.*': values('one', 'two', 'few', 'many'), // countForm
  'persons:delete.withTransactions.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.pick.rows.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.inFile.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.footer.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.lost.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.created.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.added.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.addedMany.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.occasions.nth.*': values('first', 'second', 'third', 'fourth', 'other'),
  'settings:sheetImport.occasions.createNewNth.*': values('third', 'fourth', 'other'),
  'backup:start.foundPersons.*': values('one', 'two', 'few', 'many'), // countForm
  'backup:start.foundOccasions.*': values('one', 'two', 'few', 'many'), // countForm
  'backup:start.foundTransactions.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetExport.people.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetExport.transactions.*': values('one', 'two', 'few', 'many'), // countForm
  'common:balance.row.*': values('positive', 'negative', 'settled'), // BalanceStatus
  'settings:appearance.*': values('system', 'light', 'dark'), // AppearanceChoice
  'settings:language.*': values('ar', 'en'), // AppLanguage
  'settings:about.*': values('p1', 'p2'), // About ABOUT_PARAGRAPHS
  'common:currency.*': values('EGP'),
  'transactions:direction.*': values('received', 'paid'), // Direction, lower-cased
  'common:nav.*': values('home', 'persons', 'transactions', 'occasions', 'settings'), // BottomTabName
  'settings:sheetImport.done.count.*': values('added', 'addedSingle', 'skipped', 'failed'),
  'settings:sheetImport.done.status.*': values('added', 'skipped', 'failed'),
  'settings:sheetImport.targets.*': values(...COLUMN_TARGETS),
  'settings:sheetImport.types.*': values(...COLUMN_TYPES),
  'settings:sheetImport.review.group.*': values(...REVIEW_GROUPS),
  'settings:sheetImport.review.addCount.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.review.addPeople.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.review.alone.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.review.aloneOnly.*': values('one', 'two', 'few', 'many'), // countForm
  'settings:sheetImport.issues.*': values(...ITEM_ISSUES),
};

describe('i18n completeness (011)', () => {
  test.each(NAMESPACES)('(1) %s: same keys in ar and en, every value non-empty text', (ns) => {
    // Count forms are per language (useSyncStatus `countKey`): Arabic alone has `<base>Few` (3–10),
    // English alone has `<base>One` (1). Each must sit beside its `<base>`, present in both.
    const own = { ar: 'Few', en: 'One' } as const;
    const shared = (lang: (typeof LANGS)[number]) =>
      Object.keys(keys[lang][ns]).filter((k) => {
        if (!k.endsWith(own[lang])) return true;
        const base = k.slice(0, -own[lang].length);
        return !LANGS.every((l) => base in keys[l][ns]); // orphan form → compared, so it fails
      });
    expect(shared('en').sort()).toEqual(shared('ar').sort());
    const empty = LANGS.flatMap((lang) =>
      Object.entries(keys[lang][ns])
        .filter(([, v]) => typeof v !== 'string' || v.trim() === '')
        .map(([k]) => `${lang}:${ns}:${k}`),
    );
    expect(empty).toEqual([]);
  });

  test('(2) every literal key the code uses exists in both languages', () => {
    const problems: string[] = [];
    for (const { rel, text } of files) {
      const calls = [
        ...text.matchAll(/\b(i18n\.t|tSync|t)\(\s*(['"])([^'"]+)\2/g),
        ...text.matchAll(/()i18nKey=(['"])([^'"]+)\2/g),
      ];
      for (const m of calls) {
        const full = resolve(text, m[1] || 't', m[3], m.index ?? 0);
        const miss = missingIn(full);
        if (miss.length)
          problems.push(`${rel}:${lineOf(text, m.index ?? 0)} ${full} (missing ${miss})`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('(2b) every schema message key exists in its feature namespace', () => {
    const problems: string[] = [];
    for (const { rel, text } of files.filter((f) => /features\/(\w+)\/schemas\.ts$/.test(f.rel))) {
      const ns = /features\/(\w+)\//.exec(rel)![1];
      for (const m of text.matchAll(/['"]([a-z]\w*(?:\.\w+)+)['"]/g)) {
        const miss = missingIn(`${ns}:${m[1]}`);
        if (miss.length)
          problems.push(`${rel}:${lineOf(text, m.index ?? 0)} ${ns}:${m[1]} (missing ${miss})`);
      }
    }
    expect(problems).toEqual([]);
  });

  test("(2c) every namespaced 'ns:key' string in the code exists in both languages", () => {
    const pattern = new RegExp(
      `['"\`]((?:${NAMESPACES.join('|')}):[a-zA-Z]\\w*(?:\\.\\w+)*)['"\`]`,
      'g',
    );
    const problems: string[] = [];
    for (const { rel, text } of files) {
      for (const m of text.matchAll(pattern)) {
        const miss = missingIn(m[1]);
        if (miss.length)
          problems.push(`${rel}:${lineOf(text, m.index ?? 0)} ${m[1]} (missing ${miss})`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('(3) every template key site is in the table, and every value it can take exists', () => {
    const problems: string[] = [];
    for (const { rel, text } of files) {
      for (const m of text.matchAll(/\b(tSync|t)\(\s*`([^`]*)`/g)) {
        const pattern = resolve(text, m[1], m[2].replace(/\$\{[^}]*\}/g, '*'), m.index ?? 0);
        const where = `${rel}:${lineOf(text, m.index ?? 0)}`;
        const table = TEMPLATES[pattern];
        if (!table) {
          problems.push(`${where} ${pattern} is not in the TEMPLATES table`);
          continue;
        }
        for (const v of table) {
          const full = pattern.replace('*', v);
          const miss = missingIn(full);
          if (miss.length) problems.push(`${where} ${full} (missing ${miss})`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  test('(4) no Arabic-Indic digits in any text (FR-013)', () => {
    const found = LANGS.flatMap((lang) =>
      NAMESPACES.flatMap((ns) =>
        Object.entries(keys[lang][ns])
          .filter(([, v]) => /[٠-٩۰-۹]/.test(String(v)))
          .map(([k, v]) => `${lang}:${ns}:${k} = ${String(v)}`),
      ),
    );
    expect(found).toEqual([]);
  });
});
