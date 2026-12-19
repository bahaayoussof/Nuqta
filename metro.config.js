// Metro with Sentry's serializer (audit L8): it stamps a debug ID into each bundle and source map,
// so errors from an APK or an OTA update match their uploaded source maps.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
