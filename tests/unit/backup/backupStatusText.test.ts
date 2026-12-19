// The backup warning's and the Settings row's words, per cause (owner's copy, 2026-12-17).
import { backupStatusText, backupWarningText } from '@/features/backup/backupStatusText';
import i18n from '@/i18n';
import { formatDateTime } from '@/lib/dates';
import { EMPTY_BACKUP_STATE } from '@/services/backup/deviceState';

const ar = i18n.getFixedT('ar');
const SUCCESS = Date.UTC(2026, 11, 10, 9, 30);
const ATTEMPT = Date.UTC(2026, 11, 16, 20, 5);
const linked = { ...EMPTY_BACKUP_STATE, linkedEmail: 'me@example.com' };

test('warning: each cause says its own thing', () => {
  const failing = { ...linked, lastSuccessAt: SUCCESS, lastError: 'generic' as const };
  expect(backupWarningText(ar, 'permission', failing, 'ar')).toBe(
    'النسخ مش شغال — محتاج إذن جوجل. اضغط للتفعيل.',
  );
  expect(backupWarningText(ar, 'offline', failing, 'ar')).toBe('النسخ هيشتغل أول ما النت يرجع.');
  expect(backupWarningText(ar, 'error', failing, 'ar')).toBe('حصل خطأ. حاول تاني.');
  expect(backupWarningText(ar, 'drive', failing, 'ar')).toBe(
    `النسخ فشل — آخر نسخة ناجحة ${formatDateTime(SUCCESS, 'ar')}.`,
  );
  expect(backupWarningText(ar, 'drive', { ...failing, lastSuccessAt: null }, 'ar')).toBe(
    'النسخ فشل — لسه مفيش نسخة ناجحة.',
  );
});

test('row: healthy, failing and missing permission never merge', () => {
  expect(backupStatusText(ar, { ...linked, lastSuccessAt: SUCCESS }, 'ar')).toBe(
    `آخر نسخة ناجحة: ${formatDateTime(SUCCESS, 'ar')}`,
  );
  expect(
    backupStatusText(
      ar,
      { ...linked, lastSuccessAt: SUCCESS, lastAttemptAt: ATTEMPT, lastError: 'drive_full' },
      'ar',
    ),
  ).toBe(`آخر محاولة فشلت: ${formatDateTime(ATTEMPT, 'ar')} — مساحة Google Drive خلصت`);
  expect(
    backupStatusText(
      ar,
      { ...linked, lastSuccessAt: SUCCESS, lastAttemptAt: ATTEMPT, lastError: 'generic' },
      'ar',
    ),
  ).toBe(`آخر محاولة فشلت: ${formatDateTime(ATTEMPT, 'ar')} — حصل خطأ`);
  expect(backupStatusText(ar, { ...linked, lastError: 'permission' }, 'ar')).toBe(
    'فعّل النسخ على Google Drive',
  );
  expect(backupStatusText(ar, EMPTY_BACKUP_STATE, 'ar')).toBeNull(); // not signed in
});
