/**
 * EAS Update runtime fingerprint (app.config.ts `runtimeVersion: { policy: 'fingerprint' }`).
 *
 * `ExpoConfigVersions` leaves app.json's "version" out of the hash. A release that only bumps the
 * version (a JS-only release) then keeps the same runtime, so updates published later still reach
 * the APKs people already have. Anything native (a new native package, a plugin, a permission,
 * the icon or splash) still changes the fingerprint, and needs a new APK.
 *
 * @type {import('expo/fingerprint').Config}
 */
const { SourceSkips } = require('expo/fingerprint');

module.exports = {
  sourceSkips:
    SourceSkips.ExpoConfigVersions | SourceSkips.PackageJsonAndroidAndIosScriptsIfNotContainRun,
};
