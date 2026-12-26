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

// 1.2.0 notifications: expo-notifications, expo-background-task and expo-task-manager are native
// modules absent in Jest. Every suite gets in-memory stand-ins (tests/mocks/notifications.ts):
// permission "ask" until a test changes it, and a list of what is scheduled.
jest.mock(
  'expo-notifications',
  () => jest.requireActual('./mocks/notifications').notificationsMock,
);
jest.mock(
  'expo-background-task',
  () => jest.requireActual('./mocks/notifications').backgroundTaskMock,
);
jest.mock('expo-task-manager', () => jest.requireActual('./mocks/notifications').taskManagerMock);
