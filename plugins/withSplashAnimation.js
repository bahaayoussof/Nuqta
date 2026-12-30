// The launch screen's motion. expo-splash-screen writes one drawable,
// `res/drawable/splashscreen_logo.xml`: the still mark, which is what Android below 12 shows.
// This puts the animated one beside it for Android 12 (API 31) and later.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const SOURCE = 'assets/splash/splash-logo-animated.xml';
const TARGET = 'app/src/main/res/drawable-v31/splashscreen_logo.xml';

module.exports = function withSplashAnimation(config) {
  return withDangerousMod(config, [
    'android',
    (next) => {
      const file = path.join(next.modRequest.platformProjectRoot, TARGET);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.copyFileSync(path.join(next.modRequest.projectRoot, SOURCE), file);
      return next;
    },
  ]);
};
