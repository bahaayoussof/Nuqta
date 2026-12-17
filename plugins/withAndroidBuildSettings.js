// APK size settings. `android/` is generated (gitignored), so they live here to survive prebuild and
// reach EAS builds. Do not set these keys by hand in android/gradle.properties.
const { withGradleProperties } = require('expo/config-plugins');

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

module.exports = function withAndroidBuildSettings(config) {
  return withGradleProperties(config, (next) => {
    for (const [key, value] of Object.entries(SETTINGS)) {
      const existing = next.modResults.filter((p) => p.type === 'property' && p.key === key);
      if (existing.length === 0) next.modResults.push({ type: 'property', key, value });
      for (const property of existing) property.value = value;
    }
    return next;
  });
};
