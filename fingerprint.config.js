/**
 * EAS Update runtime fingerprint (app.config.ts `runtimeVersion: { policy: 'fingerprint' }`).
 *
 * `ExpoConfigVersions` leaves app.json's "version" out of the hash. A release that only bumps the
 * version (a JS-only release) then keeps the same runtime, so updates published later still reach
 * the APKs people already have. Anything native (a new native package, a plugin, a permission,
 * the icon or splash) still changes the fingerprint, and needs a new APK.
 *
 * Also left out, because none of them changes the APK while an edit to one used to move the
 * runtime, so the next update was published and reached nobody (audit Dec 24, #3):
 * - package.json scripts, .gitignore and eas.json.
 * - `src/theme/palette.ts`: app.config.ts imports it for the two splash backgrounds only, and
 *   those are hashed with the config itself (a new splash colour still needs a new APK).
 *
 * eas.json can hold native settings (`android.gradleCommand`, `env`): after adding one there,
 * ship a new APK. Editing this file moves the runtime of every later build, so change it only
 * together with a new APK.
 *
 * @type {import('expo/fingerprint').Config}
 */
const { SourceSkips } = require('expo/fingerprint');

module.exports = {
  sourceSkips:
    SourceSkips.ExpoConfigVersions |
    SourceSkips.PackageJsonScriptsAll |
    SourceSkips.GitIgnore |
    SourceSkips.EasJson,
  ignorePaths: ['src/theme/palette.ts'],
};
