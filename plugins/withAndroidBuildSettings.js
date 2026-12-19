// APK size and R8 settings. `android/` is generated (gitignored), so they live here to survive prebuild and
// reach EAS builds. Do not set these keys by hand in android/gradle.properties.
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withGradleProperties } = require('expo/config-plugins');

const SETTINGS = {
  // R8 and resource shrinking, release builds only (read in android/app/build.gradle).
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  // Phones only. For an x86_64 emulator: ./gradlew <task> -PreactNativeArchitectures=x86_64
  reactNativeArchitectures: 'arm64-v8a,armeabi-v7a',
  // Compress native libraries inside the APK.
  'expo.useLegacyPackaging': 'true',
  // Fresco's extra decoders: the app has no GIF or WebP assets.
  'expo.gif.enabled': 'false',
  'expo.webp.enabled': 'false',
};

// R8 rules added to android/app/proguard-rules.pro.
// - Sentry Android 8.69.0 (in @sentry/react-native 8.40.0+) refers to android.app.AnrWarningResult,
//   which exists only from Android 17 (API 37). With compileSdk 36 R8 stops on the missing class
//   (minifyReleaseWithR8). package.json pins @sentry/react-native to 8.39.0 (Sentry Android 8.67.0)
//   for now; this rule keeps a later upgrade building. That code runs only on API 37+, so telling R8
//   not to warn is safe. Drop it once compileSdk is 37 or higher.
const PROGUARD_RULES = ['-dontwarn android.app.AnrWarningResult'];

function withProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (next) => {
      const file = path.join(next.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      const missing = PROGUARD_RULES.filter((rule) => !current.includes(rule));
      if (missing.length > 0) {
        const lead = current === '' || current.endsWith('\n') ? '' : '\n';
        fs.writeFileSync(file, `${current}${lead}${missing.join('\n')}\n`);
      }
      return next;
    },
  ]);
}

module.exports = function withAndroidBuildSettings(config) {
  config = withProguardRules(config);
  return withGradleProperties(config, (next) => {
    for (const [key, value] of Object.entries(SETTINGS)) {
      const existing = next.modResults.filter((p) => p.type === 'property' && p.key === key);
      if (existing.length === 0) next.modResults.push({ type: 'property', key, value });
      for (const property of existing) property.value = value;
    }
    return next;
  });
};
