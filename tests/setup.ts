// Jest setup (jest-expo preset). 004: the auth and data repositories import the local store,
// whose device state lives in AsyncStorage — its native module is absent in Jest, so every suite
// gets the library's official in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
