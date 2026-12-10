// 010 FR-001, FR-004, SC-008: the sync row lives only on Settings; Settings is a real tab; the old
// strip component is gone. Source-level check (RB-1b precedent).
const { existsSync, readFileSync } = jest.requireActual<typeof import('node:fs')>('node:fs');
const { join } = jest.requireActual<typeof import('node:path')>('node:path');

const root = join(__dirname, '../../..');
const tabs = join(root, 'src/app/(app)/(tabs)');
const read = (file: string) => readFileSync(join(tabs, file), 'utf8');

test.each(['index.tsx', 'persons.tsx', 'transactions.tsx', 'occasions.tsx'])(
  '(a) %s has no sync indicator',
  (file) => {
    expect(read(file)).not.toMatch(/SyncStatusIndicator/);
  },
);

test('(b) Settings renders the sync indicator', () => {
  expect(read('settings.tsx')).toMatch(/<SyncStatusIndicator \/>/);
});

test('(c) Settings is a routed tab with no coming-soon state', () => {
  const layout = read('_layout.tsx');
  expect(layout).toMatch(/name="settings"/);
  expect(layout).not.toMatch(/comingSoon/);
});

test('(d) SyncStatusBar is deleted', () => {
  expect(existsSync(join(root, 'src/design-system/SyncStatusBar.tsx'))).toBe(false);
});
