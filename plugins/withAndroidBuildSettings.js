// APK size and R8 settings. `android/` is generated (gitignored), so they live here to survive prebuild and
// reach EAS builds. Do not set these keys by hand in android/gradle.properties.
const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withProjectBuildGradle,
} = require('expo/config-plugins');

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
// - Sentry Replay is left out of the app (see PROJECT_GRADLE). @sentry/react-native still names its
//   classes and checks at runtime that they exist before it uses them, so R8 must not stop on them.
const PROGUARD_RULES = [
  '-dontwarn android.app.AnrWarningResult',
  '-dontwarn io.sentry.android.replay.**',
];

// Size cuts in android/app/build.gradle (Dec 20, about 2 MB together):
// - Android resources only in English and Arabic, the app's two languages. Libraries (AndroidX,
//   Material, Play services) bring strings in about 75 languages that the app never shows.
// - The Picnic tables of Bouncy Castle (~1.2 MB). Bouncy Castle comes with expo-updates for update
//   code signing, which uses RSA only (and is off for now); nothing in the app uses Picnic.
const APP_GRADLE_MARKER = '// nuqta: APK size settings (plugins/withAndroidBuildSettings.js)';
const APP_GRADLE = `
${APP_GRADLE_MARKER}
android {
    defaultConfig {
        resourceConfigurations += ["en", "ar"]
    }
    packaging {
        resources {
            excludes += ["/org/bouncycastle/pqc/crypto/picnic/*.properties"]
        }
    }
}
`;

// Sentry Session Replay (sentry-android-replay) records the screen; Sentry.init never turns it on,
// so it is left out (Sentry's documented way to drop it). Turning Replay on later means removing this.
const PROJECT_GRADLE_MARKER = '// nuqta: no Sentry Replay (plugins/withAndroidBuildSettings.js)';
const PROJECT_GRADLE = `
${PROJECT_GRADLE_MARKER}
subprojects {
    configurations.all {
        exclude group: 'io.sentry', module: 'sentry-android-replay'
    }
}
`;

function appendOnce(contents, marker, block) {
  return contents.includes(marker) ? contents : `${contents.trimEnd()}\n${block}`;
}

function withSizeGradle(config) {
  config = withAppBuildGradle(config, (next) => {
    next.modResults.contents = appendOnce(next.modResults.contents, APP_GRADLE_MARKER, APP_GRADLE);
    return next;
  });
  return withProjectBuildGradle(config, (next) => {
    next.modResults.contents = appendOnce(
      next.modResults.contents,
      PROJECT_GRADLE_MARKER,
      PROJECT_GRADLE,
    );
    return next;
  });
}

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
  config = withSizeGradle(config);
  return withGradleProperties(config, (next) => {
    for (const [key, value] of Object.entries(SETTINGS)) {
      const existing = next.modResults.filter((p) => p.type === 'property' && p.key === key);
      if (existing.length === 0) next.modResults.push({ type: 'property', key, value });
      for (const property of existing) property.value = value;
    }
    return next;
  });
};
