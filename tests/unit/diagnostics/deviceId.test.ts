// modules/device-id gives Sentry one id per phone by writing the file sentry-android reads its
// install id from. That name is inside the SDK, so an upgrade has to be checked by hand.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../../..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

const kotlin = read(
  'modules/device-id/android/src/main/java/expo/modules/nuqtadeviceid/NuqtaDeviceIdPackage.kt',
);

test('sentry-android is the version whose install id file was checked', () => {
  // If this fails after an upgrade: open io.sentry.android.core.Installation and Scope.startSession
  // in the new version's sources. Sessions must still take their id from filesDir/INSTALLATION.
  // Check the folders in src/services/diagnostics/waitingReports.ts too.
  const gradle = read('node_modules/@sentry/react-native/android/build.gradle');
  expect(gradle).toContain("def sentryAndroidVersion = '8.67.0'");
  expect(kotlin).toContain('private const val SENTRY_ID_FILE = "INSTALLATION"');
});

test('only a hash of the Android id is written', () => {
  expect(kotlin).toContain('MessageDigest.getInstance("SHA-256")');
  expect(kotlin).toContain('.digest("com.nuqta.app:device:$androidId".toByteArray())');
  expect(kotlin).toContain('file.writeText(id)');
  expect(kotlin).not.toMatch(/writeText\(androidId\)|Log\.\w\([^)]*androidId/);
});
