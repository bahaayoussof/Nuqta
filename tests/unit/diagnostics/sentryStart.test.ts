/**
 * The CommonJS builds of Sentry's packages: Jest can't load the ones picked for React Native.
 * @jest-environment-options {"customExportConditions": ["require"]}
 */
// Whether Sentry's Android side starts, with the real SDK and only its native module simulated
// (spec 018, finding 3: a check of the options we pass couldn't see that it started anyway).
import { NativeModules } from 'react-native';

jest.unmock('@sentry/react-native');

let mockPackage = 'com.nuqta.app';
jest.mock('../../../modules/app-updater', () => ({
  NuqtaAppUpdater: { packageName: () => mockPackage },
}));

/** Every method of the native module, by name, as the SDK calls it. */
const calls: string[] = [];
const native = new Proxy(
  {},
  {
    get: (_, name) =>
      typeof name === 'string' && name !== 'then'
        ? (...args: unknown[]) => {
            calls.push(name);
            return name === 'initNativeSdk'
              ? Promise.resolve(args.length > 0)
              : Promise.resolve(null);
          }
        : undefined,
  },
);

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
beforeEach(() => {
  calls.length = 0;
  // Where the SDK keeps its running client, across module copies.
  delete (globalThis as { __SENTRY__?: unknown }).__SENTRY__;
  NativeModules.RNSentry = native;
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = dev;
  jest.restoreAllMocks();
});

/** Opens the app's reporting in a fresh SDK, makes a report, and gives the native calls. */
async function open(build: { debug: boolean; id: string }): Promise<string[]> {
  mockPackage = build.id;
  (globalThis as { __DEV__: boolean }).__DEV__ = build.debug;
  await jest.isolateModulesAsync(async () => {
    const sentry = jest.requireActual<typeof import('@/services/diagnostics/sentry')>(
      '@/services/diagnostics/sentry',
    );
    sentry.initSentry();
    expect(() => sentry.reportError('test', new Error('boom'))).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  return calls;
}

test('the real app starts the Android side and hands it the report', async () => {
  const made = await open({ debug: false, id: 'com.nuqta.app' });
  expect(made).toContain('initNativeSdk');
  expect(made).toContain('captureEnvelope');
});

test.each([
  ['a debug build', { debug: true, id: 'com.nuqta.app.dev' }],
  ['a debug build with the real id', { debug: true, id: 'com.nuqta.app' }],
  ['a Nuqta Dev release build', { debug: false, id: 'com.nuqta.app.dev' }],
])('%s: the Android side is never touched, and a report goes nowhere', async (_, build) => {
  expect(await open(build)).toEqual([]);
});
