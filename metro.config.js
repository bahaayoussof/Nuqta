// Metro with Sentry's serializer (audit L8): it stamps a debug ID into each bundle and source map,
// so errors from an APK or an OTA update match their uploaded source maps.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

// The Material Symbols font (~1 MB) reaches the bundle only because expo-router imports expo-symbols
// for its native tabs and toolbar, which this app doesn't use (it draws Solar icons). Resolving the
// font package to an empty module keeps it out of the APK and of OTA updates. expo-symbols loads the
// font only when a SymbolView is drawn, so nothing runs it. Using expo-symbols on Android later
// means removing this.
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('@expo-google-fonts/material-symbols')) return { type: 'empty' };
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
