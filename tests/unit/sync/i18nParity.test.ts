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

it('ar and en have identical key sets', () => {
  expect(Object.keys(arFlat).sort()).toEqual(Object.keys(enFlat).sort());
});

it('contains every contract key, and not the auth-owned Welcome notice', () => {
  expect(Object.keys(enFlat)).toEqual(expect.arrayContaining(CONTRACT_KEYS));
  expect(Object.keys(enFlat).some((k) => k.includes('lockedDataNotice'))).toBe(false);
});

it('no value is empty; placeholders match and never use count', () => {
  const vars = (s: unknown) => (String(s).match(/{{\s*\w+\s*}}/g) ?? []).sort();
  for (const [key, value] of Object.entries(enFlat)) {
    for (const v of [value, arFlat[key]]) {
      expect([key, typeof v === 'string' && v.trim().length > 0]).toEqual([key, true]);
      expect([key, /{{\s*count\s*}}/.test(String(v))]).toEqual([key, false]);
    }
    expect([key, vars(arFlat[key])]).toEqual([key, vars(value)]);
  }
});
