// Metro with Sentry's serializer (audit L8): it stamps a debug ID into each bundle and source map,
// so errors from an APK or an OTA update match their uploaded source maps.
const path = require('path');

const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

// The Material Symbols font (~1 MB) reaches the bundle only because expo-router imports expo-symbols
// for its native tabs and toolbar, which this app doesn't use (it draws Solar icons). Resolving the
// font package to an empty module keeps it out of the APK and of OTA updates. expo-symbols loads the
// font only when a SymbolView is drawn, so nothing runs it. Using expo-symbols on Android later
// means removing this.
//
// @expo/ui is left out of the native app (package.json `expo.autolinking.exclude`), but expo-router
// still requires its JS, inside a try/catch, for native tabs and toolbars this app doesn't use.
// Pointing it at a module that throws keeps that JS out of the bundle; expo-router then sees
// @expo/ui as not installed, exactly as it would without the package.
const UNLINKED_EXPO_UI = path.join(__dirname, 'plugins', 'metro-stubs', 'unlinked-expo-ui.js');

// Two lists the app never reads (audit Dec 24, improvement 10; about 600 KB of 4.8 MB, minified):
// - zod's error messages in 60 languages: `import { z } from 'zod'` brings them all as `z.locales`.
//   The app writes its own messages, and zod imports its English ones by themselves.
// - Sentry's catalogue of attribute names (the stub says what it keeps).
const SENTRY_ATTRIBUTES = path.join(__dirname, 'plugins', 'metro-stubs', 'sentry-attributes.js');
const ZOD = path.sep + path.join('node_modules', 'zod') + path.sep;

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('@expo-google-fonts/material-symbols')) return { type: 'empty' };
  if (moduleName === '@expo/ui' || moduleName.startsWith('@expo/ui/')) {
    return { type: 'sourceFile', filePath: UNLINKED_EXPO_UI };
  }
  if (moduleName === '@sentry/conventions/attributes') {
    return { type: 'sourceFile', filePath: SENTRY_ATTRIBUTES };
  }
  if (moduleName === '../locales/index.js' && context.originModulePath.includes(ZOD)) {
    return { type: 'empty' };
  }
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
