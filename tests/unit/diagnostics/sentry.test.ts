// L8: the Sentry scrubber never lets ledger data through, and init uses the configured DSN
// unless the environment overrides it.
import * as Sentry from '@sentry/react-native';
import type { Event } from '@sentry/react-native';

import {
  DEFAULT_SENTRY_DSN,
  errorChain,
  initSentry,
  scrubBreadcrumb,
  reportError,
  scrubSentryEvent,
} from '@/services/diagnostics/sentry';

const event = (): Event => ({
  message: 'store failed for Amal +201012345678 (150000) — me@example.com',
  user: { id: 'device-1', email: 'me@example.com' },
  extra: { record: 'Amal' },
  request: { url: 'https://drive.example/files/abc?token=x' },
  contexts: {
    os: { name: 'Android', version: '15' },
    device: { model: 'CPH2649' },
    custom: { record: 'Amal' },
  },
  exception: { values: [{ type: 'Error', value: 'bad amount 150000 for +201012345678' }] },
  breadcrumbs: [{ message: 'opening Amal 150000', data: { name: 'Amal' } }],
});

describe('Sentry PII scrubbing (L8)', () => {
  test('redacts phones, emails and long numbers from messages, and strips user/extra/request', () => {
    const scrubbed = scrubSentryEvent(event())!;
    expect(scrubbed.message).toBe('store failed for Amal [phone] ([number]) — [email]');
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.extra).toBeUndefined();
    expect(scrubbed.request).toBeUndefined();
    expect(scrubbed.exception!.values![0].value).toBe('bad amount [number] for [phone]');
    expect(scrubbed.breadcrumbs![0].message).toBe('opening Amal [number]');
    expect(scrubbed.breadcrumbs![0].data).toBeUndefined();
  });

  test('keeps device/app context, drops custom contexts', () => {
    const scrubbed = scrubSentryEvent(event())!;
    expect(scrubbed.contexts?.os).toEqual({ name: 'Android', version: '15' });
    expect(scrubbed.contexts?.device).toEqual({ model: 'CPH2649' });
    expect(scrubbed.contexts?.custom).toBeUndefined();
  });

  // Owner, Jan 2: only what helps to fix a fault. The fields are those sentry-android 8.67.0 sends.
  test('keeps the facts on the list, and drops the rest and any new one', () => {
    const device = {
      id: 'hash',
      manufacturer: 'OnePlus',
      brand: 'OnePlus',
      model: 'NE2215',
      locale: 'ar_EG',
      memory_size: 8,
      free_memory: 2,
      low_memory: false,
      storage_size: 128,
      free_storage: 9,
      online: true,
      connection_type: 'wifi',
      connection_effective_type: '4g',
    };
    const app = { app_identifier: 'com.nuqta.app', app_name: 'Nuqta', app_version: '1.2.0' };
    const scrubbed = scrubSentryEvent({
      contexts: {
        device: {
          ...device,
          battery_level: 40,
          charging: true,
          battery_temperature: 30,
          timezone: 'Africa/Cairo',
          boot_time: '2027-01-01',
          processor_count: 8,
          processor_frequency: 3000,
          chipset: 'QTI',
          archs: ['arm64-v8a'],
          screen_width_pixels: 1080,
          screen_dpi: 450,
          orientation: 'portrait',
          something_new: 1,
        },
        os: { name: 'Android', version: '15', rooted: true, kernel_version: '5', build: 'x' },
        app: {
          ...app,
          app_build: '16',
          app_start_time: '2027-01-02',
          permissions: { CAMERA: 'not_granted' },
        },
        culture: { locale: 'ar-EG', timezone: 'Africa/Cairo', calendar: 'gregory' },
        something_new: { a: 1 },
        constructor: { a: 1 },
      },
      tags: {
        scope: 'store',
        'expo.updates.update_id': 'u1',
        isSideLoaded: 'true',
        installerStore: 'com.android.chrome',
      },
    } as unknown as Event)!;
    expect(scrubbed.contexts).toEqual({
      device,
      os: { name: 'Android', version: '15' },
      app: { ...app, app_build: '16' },
      culture: { locale: 'ar-EG' },
    });
    expect(scrubbed.tags).toEqual({ scope: 'store', 'expo.updates.update_id': 'u1' });
  });

  test('drops the touch breadcrumbs an event already holds, and keeps the others', () => {
    const scrubbed = scrubSentryEvent<Event>({
      breadcrumbs: [
        { category: 'touch', message: 'Touch event within element: Amal' },
        { category: 'ui.multiClick', message: 'Amal' },
        { category: 'ui.lifecycle', type: 'navigation' },
      ],
    })!;
    expect(scrubbed.breadcrumbs).toEqual([{ category: 'ui.lifecycle', type: 'navigation' }]);
  });

  test('a clean event passes through unchanged', () => {
    const clean: Event = { message: 'database is locked' };
    expect(scrubSentryEvent(clean)).toEqual(clean);
  });
});

describe('Sentry init', () => {
  const init = Sentry.init as jest.Mock;
  const capture = Sentry.captureException as jest.Mock;
  const dev = (globalThis as { __DEV__: boolean }).__DEV__;
  const setDev = (on: boolean) => {
    (globalThis as { __DEV__: boolean }).__DEV__ = on;
  };
  afterAll(() => setDev(dev));

  beforeEach(() => {
    init.mockClear();
    capture.mockClear();
    setDev(false);
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
  });

  test('without an env var, init uses the configured default DSN', () => {
    expect(initSentry()).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    const options = init.mock.calls[0][0] as Record<string, unknown>;
    expect(options.dsn).toBe(DEFAULT_SENTRY_DSN);
    expect(options.environment).toBe('production');
    expect(options.sendDefaultPii).toBe(false);
    expect(options.beforeSend).toBe(scrubSentryEvent);
    expect(options.beforeBreadcrumb).toBe(scrubBreadcrumb);
    expect(options).not.toHaveProperty('tracesSampleRate');
    expect(options).not.toHaveProperty('profilesSampleRate');
    expect(options).not.toHaveProperty('replaysSessionSampleRate');
    expect(options).not.toHaveProperty('enableLogs');
  });

  // Spec 018, finding 3. What the Android side does is in sentryStart.test.ts.
  test('a debug build never starts it, even with its own DSN', () => {
    setDev(true);
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://other@o0.ingest.sentry.io/0';
    expect(initSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  test('EXPO_PUBLIC_SENTRY_DSN overrides the default DSN', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://other@o0.ingest.sentry.io/0';
    initSentry();
    expect(init).toHaveBeenCalledTimes(1);
    expect((init.mock.calls[0][0] as Record<string, unknown>).dsn).toBe(
      'https://other@o0.ingest.sentry.io/0',
    );
  });

  test('reportError captures with the scope as a tag', () => {
    reportError('store', new Error('boom'));
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(capture.mock.calls[0][1]).toEqual({ tags: { scope: 'store' } });
  });
});

describe('scrubBreadcrumb', () => {
  // Audit Dec 24, #27.
  test.each([
    '+20 100 123-4567',
    '0100 123 4567',
    '010-0123-4567',
    '(02) 2345 6789',
    '٠١٠٠١٢٣٤٥٦٧',
    '۰۱۰۰ ۱۲۳ ۴۵۶۷',
  ])('redacts %s, however it is written', (phone) => {
    expect(scrubBreadcrumb({ message: `called ${phone} now` })!.message).toBe('called [phone] now');
  });

  test('keeps short numbers, codes and versions', () => {
    const message = 'HTTP 503 after 12 s in 1.0.2 (code 1555)';
    expect(scrubBreadcrumb({ message })!.message).toBe(message);
  });

  test('drops the data and redacts the message as the crumb is recorded', () => {
    const crumb = scrubBreadcrumb({
      category: 'fetch',
      message: 'called 01012345678 and a@b.co',
      data: { url: 'https://www.googleapis.com/drive/v3/files/abc?alt=media' },
    })!;
    expect(crumb.data).toBeUndefined();
    expect(crumb.message).toBe('called [phone] and [email]');
    expect(crumb.category).toBe('fetch');
  });

  // Audit Jan 1: `Sentry.wrap` puts the touched element's label or text in the message.
  test.each(['touch', 'ui.multiClick'])('records nothing for a %s breadcrumb', (category) => {
    expect(
      scrubBreadcrumb({ category, message: 'Touch event within element: Amal, 300' }),
    ).toBeNull();
  });
});

// Zaki's phone, Dec 24: a debug build showed "could not load" and nowhere said why.
test('the console line of a debug build gives an error and what caused it', () => {
  const cause = new Error('local store: io', { cause: new Error('no local store open') });
  expect(errorChain(new Error('server_error', { cause }))).toBe(
    'server_error ← local store: io ← no local store open',
  );
  expect(errorChain('plain text')).toBe('plain text');
});
