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
let startOptions: Record<string, unknown> = {};
let report = '';
/** Some of what sentry-android says about the phone when a report is made. */
const PHONE = {
  contexts: {
    device: { model: 'NE2215', battery_level: 40 },
    os: { version: '15', rooted: false },
  },
  tags: { isSideLoaded: 'true' },
};
const native = new Proxy(
  {},
  {
    get: (_, name) =>
      typeof name === 'string' && name !== 'then'
        ? (...args: unknown[]) => {
            calls.push(name);
            if (name === 'fetchNativeDeviceContexts') return Promise.resolve(PHONE);
            if (name === 'captureEnvelope') report = atob(args[0] as string);
            if (name !== 'initNativeSdk') return Promise.resolve(null);
            startOptions = args[0] as Record<string, unknown>;
            return Promise.resolve(true);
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
  // The SDK adds its facts about the phone before our cleaning runs, not after it.
  expect(report).toContain('boom');
  expect(report).toContain('"model":"NE2215"');
  expect(report).not.toMatch(/battery_level|rooted|isSideLoaded/);
  // What the Android side is told to keep out of its own trail.
  expect(startOptions).toMatchObject({
    enableSystemEventBreadcrumbs: false,
    enableNetworkEventBreadcrumbs: false,
    enableUserInteractionBreadcrumbs: false,
  });
});

test.each([
  ['a debug build', { debug: true, id: 'com.nuqta.app.dev' }],
  ['a debug build with the real id', { debug: true, id: 'com.nuqta.app' }],
  ['a Nuqta Dev release build', { debug: false, id: 'com.nuqta.app.dev' }],
])('%s: the Android side is never touched, and a report goes nowhere', async (_, build) => {
  expect(await open(build)).toEqual([]);
});
