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
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('@expo-google-fonts/material-symbols')) return { type: 'empty' };
  if (moduleName === '@expo/ui' || moduleName.startsWith('@expo/ui/')) {
    return { type: 'sourceFile', filePath: UNLINKED_EXPO_UI };
  }
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
