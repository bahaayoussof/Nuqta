// The debug build installs beside the app people have: its own id (com.nuqta.app.dev) and its own
// name. The release build keeps com.nuqta.app and «Nuqta». `android/` is generated, so this lives
// here to survive prebuild.
//
// - The Kotlin/Java package stays com.nuqta.app, so launch it with
//   `expo run:android --app-id com.nuqta.app.dev` (`npm run android` passes it).
// - Google sign-in needs its own Android OAuth client in the same Google Cloud project:
//   package com.nuqta.app.dev with the SHA-1 of the debug keystore.
const fs = require('node:fs');
const path = require('node:path');
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

const SUFFIX = '.dev';
const APP_NAME = 'Nuqta Dev';

const MARKER = '// nuqta: debug build beside the release app (plugins/withDebugAppId.js)';
const GRADLE = `
${MARKER}
android {
    buildTypes {
        debug {
            applicationIdSuffix "${SUFFIX}"
        }
    }
}
`;

// The debug source set's strings win over main's, in debug builds only.
const STRINGS = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="app_name">${APP_NAME}</string>
</resources>
`;

module.exports = function withDebugAppId(config) {
  const withGradle = withAppBuildGradle(config, (next) => {
    const { contents } = next.modResults;
    if (!contents.includes(MARKER)) next.modResults.contents = `${contents.trimEnd()}\n${GRADLE}`;
    return next;
  });
  return withDangerousMod(withGradle, [
    'android',
    (next) => {
      const dir = path.join(next.modRequest.platformProjectRoot, 'app/src/debug/res/values');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'strings.xml'), STRINGS);
      return next;
    },
  ]);
};
