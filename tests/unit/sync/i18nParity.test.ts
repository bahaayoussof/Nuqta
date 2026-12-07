import arSync from '@/i18n/locales/ar/sync.json';
import enSync from '@/i18n/locales/en/sync.json';

/** T021 — `sync` namespace: ar/en parity, no empty values, `n` (never `count`) interpolation. */

function flatten(value: unknown, prefix = ''): Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return { [prefix]: value };
  }
  return Object.entries(value).reduce<Record<string, unknown>>(
    (all, [key, child]) => ({ ...all, ...flatten(child, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}

const arFlat = flatten(arSync);
const enFlat = flatten(enSync);

/** Every key named in contracts/ui-states.md for the `sync` namespace. */
const CONTRACT_KEYS = [
  'status.offlinePending', 'status.waiting', 'status.syncing', 'status.attention',
  'status.signInRequired', 'status.signInRequiredHelp', 'status.foregroundOnlyInfo',
  'marker.pending', 'marker.blocked',
  'reason.validation', 'reason.conflict', 'reason.conflictArchive', 'reason.archivedRemotely',
  'reason.generic', 'conflict.keepMineHint',
  'discard.title', 'discard.body', 'discard.confirm',
  'signOut.title', 'signOut.chooseBody', 'signOut.pendingTitle', 'signOut.pendingBody',
  'signOut.blockedNote', 'signOut.confirmDelete', 'signOut.cancel', 'signOut.syncNow',
  'signOut.signOutKeep', 'signOut.signOutRemove', 'signOut.signOutAnyway',
  'init.preparing', 'init.failed', 'init.needsConnection', 'init.upgradeFailed',
  'deletion.pending', 'deletion.localOnly', 'deletion.confirmedTitle', 'deletion.confirmedBody',
  'deletion.keep', 'deletion.remove', 'deletion.removeConfirm', 'deletion.notCompleted',
  'otherData.title', 'otherData.item', 'otherData.remove', 'otherData.confirmTitle',
  'otherData.confirmBody',
  'errors.needsConnection',
];

const COUNTED_SUFFIX = /(Few|One)$/;
const baseKey = (k: string) => k.replace(COUNTED_SUFFIX, '');
const arBases = Array.from(new Set(Object.keys(arFlat).map(baseKey))).sort();
const enBases = Array.from(new Set(Object.keys(enFlat).map(baseKey))).sort();

it('ar and en have identical base key sets and two-form counted pairs', () => {
  expect(arBases).toEqual(enBases);
  for (const base of enBases) {
    const hasFew = `${base}Few` in arFlat;
    const hasOne = `${base}One` in enFlat;
    expect([base, hasFew]).toEqual([base, hasOne]);
  }
  expect(Object.keys(arFlat).some((k) => /_(zero|one|two|few|many|other)$/.test(k))).toBe(false);
  expect(Object.keys(enFlat).some((k) => /_(zero|one|two|few|many|other)$/.test(k))).toBe(false);
});

it('contains every contract key, and not the auth-owned Welcome notice', () => {
  expect(enBases).toEqual(expect.arrayContaining(CONTRACT_KEYS));
  expect(Object.keys(enFlat).some((k) => k.includes('lockedDataNotice'))).toBe(false);
});

it('no value is empty; placeholders match and never use count', () => {
  const vars = (s: unknown) => (String(s).match(/{{\s*\w+\s*}}/g) ?? []).sort();
  for (const [key, value] of Object.entries(enFlat)) {
    expect([key, typeof value === 'string' && value.trim().length > 0]).toEqual([key, true]);
    expect([key, /{{\s*count\s*}}/.test(String(value))]).toEqual([key, false]);
    if (key in arFlat) {
      expect([key, vars(arFlat[key])]).toEqual([key, vars(value)]);
    }
  }
  for (const [key, value] of Object.entries(arFlat)) {
    expect([key, typeof value === 'string' && value.trim().length > 0]).toEqual([key, true]);
    expect([key, /{{\s*count\s*}}/.test(String(value))]).toEqual([key, false]);
  }
});

// --- 005 T040: `transactions` namespace (contracts/ui-screens.md §Approved copy U1) -------------

describe('transactions namespace', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ar = flatten(require('@/i18n/locales/ar/transactions.json'));
  const en = flatten(require('@/i18n/locales/en/transactions.json'));
  /* eslint-enable @typescript-eslint/no-require-imports */

  const TX_KEYS = [
    'title', 'subtitle', 'add', 'search.placeholder',
    'filter.action', 'filter.chip', 'filter.all', 'filter.title', 'filter.direction',
    'filter.person', 'filter.occasion', 'filter.anyPerson', 'filter.anyOccasion',
    'filter.apply', 'filter.clear', 'list.section', 'list.sort',
    // Added 2026-12-07 on user request (list load-error state; not in U1).
    'loadFailed', 'retry',
    'direction.received', 'direction.paid', 'empty.title', 'empty.body',
    'noResults.title', 'noResults.clear',
    'form.titleNew', 'form.titleEdit', 'form.close', 'form.amount', 'form.currency',
    'form.helperReceived', 'form.helperPaid', 'form.person', 'form.personPlaceholder',
    'form.personSearch', 'form.occasion', 'form.noOccasion', 'form.date', 'form.note',
    'form.notePlaceholder', 'form.save', 'form.saveEdit', 'form.archivedSuffix',
    'noPersons.title', 'noPersons.body', 'noPersons.add',
    'validation.amountRequired', 'validation.amountInvalid', 'validation.amountTooSmall',
    'validation.amountDecimals', 'validation.amountTooLarge', 'validation.personRequired',
    'validation.noteTooLong',
    'details.title', 'details.back', 'details.amount', 'details.person', 'details.profile',
    'details.occasion', 'details.noOccasion', 'details.date', 'details.note', 'details.edit',
    'details.delete', 'details.backToList',
    'delete.title', 'delete.body', 'delete.cancel', 'delete.confirm',
    'toast.saved', 'toast.deleted',
    'errors.generic', 'errors.notFound', 'errors.personArchived', 'errors.occasionArchived',
    'errors.storageFull',
  ];

  it('ar/en parity and exactly the contract keys', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(en).sort()).toEqual([...TX_KEYS].sort());
  });

  it('no empty value; placeholders match; {{n}} only, never count; no EGP in Arabic', () => {
    const vars = (s: unknown) => (String(s).match(/{{\s*\w+\s*}}/g) ?? []).sort();
    for (const key of TX_KEYS) {
      for (const v of [ar[key], en[key]]) {
        expect([key, typeof v === 'string' && v.trim().length > 0]).toEqual([key, true]);
        expect([key, /{{\s*count\s*}}/.test(String(v))]).toEqual([key, false]);
      }
      expect([key, vars(ar[key])]).toEqual([key, vars(en[key])]);
      expect([key, /EGP/.test(String(ar[key]))]).toEqual([key, false]);
    }
  });
});
