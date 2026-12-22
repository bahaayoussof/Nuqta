// Jest setup (jest-expo preset). 004: the auth and data repositories import the local store,
// whose device state lives in AsyncStorage — its native module is absent in Jest, so every suite
// gets the library's official in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The backup key and the device state live in expo-secure-store (Keystore): the native module is
// absent in Jest, so every suite shares the in-memory mock in tests/mocks/secureStore.ts.
// `resetSecureStoreMock()` in a `beforeEach` keeps a key or device id from leaking between tests.
jest.mock('expo-secure-store', () => jest.requireActual('./mocks/secureStore').secureStoreMock);

// Sentry's native module is absent in Jest: init and captureException are no-ops the diagnostics
// tests assert on.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
}));

// App lock (Dec 22): the phone's prompt is native. By default the phone has a fingerprint and
// every prompt says yes; the app-lock tests drive these mocks for the other answers.
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(async () => 3),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));
