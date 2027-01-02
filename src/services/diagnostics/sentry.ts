// Crash and error reporting (audit L8) via Sentry — error monitoring only.
//
// The DSN is configured below as the default (the Nuqta Sentry project); `EXPO_PUBLIC_SENTRY_DSN`
// (an EAS environment variable or `.env`, see `.env.example`) overrides it when set, e.g. for a
// staging project. A DSN is a public client key, not a secret — it is meant to be embedded in the
// app — but it lives only here, never in a log, a commit message or anywhere else.
//
// Deliberately error monitoring ONLY: no tracing, profiling, session replay, feedback widget or
// logs. Replay would record the screen (names, amounts); tracing spans carry route params; log
// capture could carry record contents. `sendDefaultPii` stays false and the app never calls
// `Sentry.setUser`. The one identifier is the id Sentry counts phones by, a hash of the Android ID
// written by modules/device-id before the SDK starts. Every report carries it: a JS report among the
// device's facts (`contexts.device.id`), and a native one, which doesn't pass `beforeSend`, as its
// user too. The privacy policy in the app names it and the other facts a report holds
// (features/settings/privacyPolicy.ts): a change to what is sent changes that text too.
//
// Touches are not recorded: `Sentry.wrap` would keep a breadcrumb for every tap with the text of
// what was touched (a person's name, a note, an amount), so `scrubBreadcrumb` drops them all.
//
// PII scrubbing: the app never puts record contents (names, phone numbers, amounts) into an
// error's message — errors carry codes, not data — and `scrubSentryEvent` is the second line of
// defence: it strips the fields an event could carry data in (`user`, `extra`, `request`,
// breadcrumb data, every fact and tag not on a list) and redacts anything that looks like a phone
// number, an email address or a long number in any message text. A name cannot be redacted by
// pattern, so the first line (never put data in errors) is the one that matters; do not add record
// contents to an error, a breadcrumb or `extra` and expect this to save it.
//
// Source-map upload: the wizard's code changes are already in place (the
// `@sentry/react-native/expo` config plugin in app.config.ts and the Metro serializer in
// metro.config.js), so EAS Builds upload source maps automatically — once SENTRY_AUTH_TOKEN
// is set as an EAS environment variable for the environments you build (preview,
// production). OTA updates do NOT upload themselves: ota-update.yml runs
// `sentry-expo-upload-sourcemaps dist` after `eas update`, which needs the same token as a
// GitHub repository secret. The native side is in every APK since 1.0.1. Google Play's Data Safety
// form must declare the reports and the phone's id before the app is published there.
import * as Sentry from '@sentry/react-native';
import type { Breadcrumb, Event } from '@sentry/react-native';

import { isDevApp } from '@/lib/devApp';

/** The Nuqta Sentry project's DSN (public client key). Overridden by `EXPO_PUBLIC_SENTRY_DSN`. */
export const DEFAULT_SENTRY_DSN =
  'https://55f474fca146b9bfbf0834c0cc3f3674@o4507870991351808.ingest.de.sentry.io/4512629321564240';

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/** With or without spaces, dashes, dots or brackets between the digits: "+20 100 123-4567". */
const PHONE_RE = /\(?(?:\+\d|(?<!\d)0\d)(?:[\s\-.)]{0,2}\d){7,13}/g;
const LONG_NUMBER_RE = /\d{6,}|\d(?:[\s\-]?\d){8,}/g;
const EASTERN_DIGITS_RE = /[٠-٩۰-۹]/g;

function redact(text: string | undefined): string | undefined {
  if (!text) return text;
  return text
    .replace(EASTERN_DIGITS_RE, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(EMAIL_RE, '[email]')
    .replace(PHONE_RE, '[phone]')
    .replace(LONG_NUMBER_RE, '[number]');
}

/**
 * The only facts a report may carry, by group: what helps to fix a fault, and the phone's id, which
 * tells how many phones it happened on. The SDK adds many more by itself (battery, processor, time
 * zone, screen, boot time, root, permissions), and an upgrade can add others, so this lists what
 * stays (owner, Jan 2). A new field here goes in the privacy policy too. Native crash reports don't
 * pass through here: the SDK puts all of its facts in them.
 */
const ALLOWED_FACTS = new Map<string, readonly string[]>(
  Object.entries({
    device: [
      'id',
      'manufacturer',
      'brand',
      'model',
      'locale',
      'memory_size',
      'free_memory',
      'low_memory',
      'storage_size',
      'free_storage',
      'online',
      'connection_type',
      'connection_effective_type',
    ],
    os: ['name', 'version'],
    app: ['app_identifier', 'app_name', 'app_version', 'app_build'],
    runtime: ['name', 'version'],
    culture: ['locale'],
  }),
);

/** The labels a report may carry: the area that failed, the app's code and the quick update. */
const ALLOWED_TAGS = new Set([
  'scope',
  'hermes',
  'event.origin',
  'event.environment',
  'turbo_module.name',
  'turbo_module.method',
  'expo.updates.update_id',
  'expo.updates.channel',
  'expo.updates.runtime_version',
  'expo.updates.emergency_launch',
]);

function pick<T extends object>(from: T, allowed: (key: string) => boolean): T {
  return Object.fromEntries(Object.entries(from).filter(([key]) => allowed(key))) as T;
}

/**
 * The breadcrumbs `Sentry.wrap` records for a tap ("Touch event within element: …") and for repeated
 * taps. Their message is the touched element's label or text, which in Nuqta is often a name, a note
 * or an amount. No pattern can find a name, so the whole breadcrumb goes (audit Jan 1).
 */
const TOUCH_CATEGORIES = new Set(['touch', 'ui.multiClick']);

function isTouch(crumb: Breadcrumb): boolean {
  return crumb.category !== undefined && TOUCH_CATEGORIES.has(crumb.category);
}

/** Removes or redacts anything that could carry ledger data from a Sentry event. Exported for tests. */
export function scrubSentryEvent<T extends Event>(event: T): T {
  event.user = undefined;
  event.extra = undefined;
  event.request = undefined;
  if (event.contexts) {
    for (const [group, facts] of Object.entries(event.contexts)) {
      const allowed = ALLOWED_FACTS.get(group);
      if (allowed && facts) event.contexts[group] = pick(facts, (key) => allowed.includes(key));
      else delete event.contexts[group];
    }
  }
  if (event.tags) event.tags = pick(event.tags, (key) => ALLOWED_TAGS.has(key));
  event.message = redact(event.message);
  for (const value of event.exception?.values ?? []) {
    value.value = redact(value.value);
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.filter((crumb) => !isTouch(crumb));
    for (const crumb of event.breadcrumbs) {
      crumb.data = undefined;
      crumb.message = redact(crumb.message);
    }
  }
  return event;
}

/**
 * Strips a breadcrumb as it is recorded, not only when an event is sent: the SDK copies JS
 * breadcrumbs to the native side, and a native crash report is sent from there without passing
 * `beforeSend` (review Dec 23, item 6). A touch is not recorded at all. Any other breadcrumb loses
 * its data (request URLs with Drive file ids), and its message is redacted like an event's.
 * Exported for tests.
 */
export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (isTouch(crumb)) return null;
  return { ...crumb, data: undefined, message: redact(crumb.message) };
}

/**
 * Starts Sentry error reporting with the configured DSN (`EXPO_PUBLIC_SENTRY_DSN` wins), and says
 * whether it did. A debug build and Nuqta Dev never start it: their noise would hide real crashes
 * (audit Dec 24, #27), and their phones would count as users. `enabled: false` is not enough, since
 * the SDK starts its Android side whatever it says, and that side then sends the "app opened" signal
 * and native crashes (spec 018, finding 3). Nothing else starts it: the SDK's own manifest turns off
 * the start by itself. With no start, `captureException` does nothing.
 */
export function initSentry(): boolean {
  if (__DEV__ || isDevApp()) return false;
  Sentry.init({
    dsn: process.env.EXPO_PUBLIC_SENTRY_DSN || DEFAULT_SENTRY_DSN,
    environment: 'production',
    sendDefaultPii: false,
    beforeSend: scrubSentryEvent,
    beforeBreadcrumb: scrubBreadcrumb,
    // The Android side's own trail, which a native crash report carries as it is: no battery, screen
    // or airplane mode, no network state (with whether a VPN is on), and no taps.
    enableSystemEventBreadcrumbs: false,
    enableNetworkEventBreadcrumbs: false,
    enableUserInteractionBreadcrumbs: false,
  });
  return true;
}

/** "local store: io ← no local store open": an error's message and those of its causes. */
export function errorChain(error: unknown): string {
  const messages: string[] = [];
  for (let e = error; e != null && messages.length < 5; e = (e as { cause?: unknown }).cause) {
    messages.push(e instanceof Error ? e.message : String(e));
  }
  return messages.join(' ← ');
}

/**
 * Reports an unexpected error (a programming error, or a store failure the user only sees as a
 * generic failure). Expected, user-facing failures (offline, drive_full, permission, ...) are NOT
 * reported: they are not bugs and would spam the project. Reporting never throws.
 * A debug build sends nothing, so there it writes the error, with what caused it, to the console.
 */
export function reportError(scope: string, error: unknown): void {
  if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn(`[${scope}] ${errorChain(error)}`);
  try {
    Sentry.captureException(error instanceof Error ? error : new Error(String(error)), {
      tags: { scope },
    });
  } catch {
    // Reporting must never break the app.
  }
}
