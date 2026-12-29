// Nuqta Dev: a test build that installs beside the app people have, with its own id
// (com.nuqta.app.dev) and its own name. `android/` is generated, so this lives here to survive
// prebuild.
//
// - A debug build is always Nuqta Dev.
// - A release build is Nuqta Dev only when `NUQTA_DEV_RELEASE=1` is set for prebuild. Without it
//   the release build keeps com.nuqta.app and «Nuqta». A dev release also skips the Sentry
//   source-map upload (no token on a local machine), and app.config.ts turns OTA updates off in
//   it. Inside the app, the `.dev` id turns off APK updates and Sentry (src/lib/devApp.ts).
// - Both are signed with the debug keystore, so Google sign-in needs one Android OAuth client:
//   package com.nuqta.app.dev with that keystore's SHA-1, in the same Google Cloud project.
// - The Kotlin/Java package stays com.nuqta.app, so launch the debug build with
//   `expo run:android --app-id com.nuqta.app.dev` (`npm run android` passes it).
const fs = require('node:fs');
const path = require('node:path');
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

const SUFFIX = '.dev';
const APP_NAME = 'Nuqta Dev';

const START = '// nuqta: Nuqta Dev beside the release app (plugins/withDevAppId.js)';
const END = '// nuqta: end of Nuqta Dev';

const DEV_RELEASE_GRADLE = `
android {
    buildTypes {
        release {
            applicationIdSuffix "${SUFFIX}"
        }
    }
}

// Read by sentry.gradle.kts: no source-map upload for a local test build.
project.ext.shouldSentryAutoUploadGeneral = { -> false }
`;

const gradleBlock = (devRelease) => `${START}
android {
    buildTypes {
        debug {
            applicationIdSuffix "${SUFFIX}"
        }
    }
}
${devRelease ? DEV_RELEASE_GRADLE : ''}${END}
`;

// A build type's strings win over main's, in that build type only.
const STRINGS = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="app_name">${APP_NAME}</string>
</resources>
`;

module.exports = function withDevAppId(config) {
  const devRelease = process.env.NUQTA_DEV_RELEASE === '1';
  const withGradle = withAppBuildGradle(config, (next) => {
    // Replaced, not only added: a prebuild without the flag over a dev one must undo it.
    const rest = next.modResults.contents
      .replace(new RegExp(`\\n?${escape(START)}[\\s\\S]*?${escape(END)}\\n?`), '\n')
      .trimEnd();
    next.modResults.contents = `${rest}\n\n${gradleBlock(devRelease)}`;
    return next;
  });
  return withDangerousMod(withGradle, [
    'android',
    (next) => {
      for (const [buildType, on] of [
        ['debug', true],
        ['release', devRelease],
      ]) {
        const dir = path.join(next.modRequest.platformProjectRoot, 'app/src', buildType, 'res/values');
        const file = path.join(dir, 'strings.xml');
        if (on) {
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(file, STRINGS);
        } else {
          fs.rmSync(file, { force: true });
        }
      }
      return next;
    },
  ]);
};

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
