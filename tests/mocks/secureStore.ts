// In-memory `expo-secure-store` for Jest: the native module is absent, and the device state and
// the backup key must not leak between tests — a stale device id or key would make suites
// order-dependent. Call `resetSecureStoreMock()` in a `beforeEach` of any suite that asserts on a
// missing key or a fresh device id.
const store = new Map<string, string>();

export const secureStoreMock = {
  getItemAsync: jest.fn(async (key: string): Promise<string | null> => store.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string): Promise<void> => {
    store.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string): Promise<void> => {
    store.delete(key);
  }),
};

export function resetSecureStoreMock(): void {
  store.clear();
  secureStoreMock.getItemAsync.mockClear();
  secureStoreMock.setItemAsync.mockClear();
  secureStoreMock.deleteItemAsync.mockClear();
}
