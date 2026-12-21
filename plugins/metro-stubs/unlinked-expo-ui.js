// Stands in for @expo/ui in the JS bundle (see metro.config.js). Its native code is not in the app,
// so importing it must fail the same way as when the package is missing.
throw new Error('@expo/ui is not linked into this app.');
