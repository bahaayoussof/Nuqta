// Crash and error reporting (audit L8) via Sentry — error monitoring only, and only when the user
// has configured a DSN. The DSN comes from `EXPO_PUBLIC_SENTRY_DSN` (an EAS environment variable
// or `.env`, see `.env.example`): it is a public client key, not a secret, and it is inlined into
// the JS bundle at build/publish time. With no DSN configured `initSentry` is a no-op — the app
// behaves exactly as without Sentry — so nothing is ever sent before the user creates a Sentry
// account and project and sets the DSN. Never invent or hardcode a DSN here.
//
// Deliberately error monitoring ONLY: no tracing, profiling, session replay, feedback widget or
// logs. Replay would record the screen (names, amounts); tracing spans carry route params; log
// capture could carry record contents. `sendDefaultPii` stays false and the app never calls
// `Sentry.setUser`: reports carry no identity.
//
// PII scrubbing: the app never puts record contents (names, phone numbers, amounts) into an
// error's message — errors carry codes, not data — and `scrubSentryEvent` is the second line of
// defence: it strips the fields an event could carry data in (`user`, `extra`, `request`,
// breadcrumb data, non-device contexts) and redacts anything that looks like a phone number, an
// email address or a long number in any message text. A name cannot be redacted by pattern, so the
// first line (never put data in errors) is the one that matters; do not add record contents to an
// error, a breadcrumb or `extra` and expect this to save it.
//
// What still needs the user: a Sentry project exists only after they create it. Then, for native
// crashes and automatic source-map upload, run `npx sentry wizard reactNative` (it adds the
// `@sentry/react-native/expo` config plugin and the Metro serializer). Until a new APK is built,
// an OTA update only starts JS error reporting — the Sentry native module is not in the current APK.
import * as Sentry from '@sentry/react-native';
import type { Event } from '@sentry/react-native';

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const PHONE_RE = /\+\d{7,15}|01[0-9]\d{8}/g;
const LONG_NUMBER_RE = /\d{6,}/g;

function redact(text: string | undefined): string | undefined {
  if (!text) return text;
  return text
    .replace(EMAIL_RE, '[email]')
    .replace(PHONE_RE, '[phone]')
    .replace(LONG_NUMBER_RE, '[number]');
}

/** The only event contexts a report may carry: the device and the app, never record data. */
const SAFE_CONTEXTS = new Set(['os', 'device', 'app', 'runtime', 'culture']);

/** Removes or redacts anything that could carry ledger data from a Sentry event. Exported for tests. */
export function scrubSentryEvent(event: Event): Event | null {
  event.user = undefined;
  event.extra = undefined;
  event.request = undefined;
  if (event.contexts) {
    for (const key of Object.keys(event.contexts)) {
      if (!SAFE_CONTEXTS.has(key)) delete event.contexts[key];
    }
  }
  event.message = redact(event.message);
  for (const value of event.exception?.values ?? []) {
    value.value = redact(value.value);
  }
  for (const crumb of event.breadcrumbs ?? []) {
    crumb.data = undefined;
    crumb.message = redact(crumb.message);
  }
  return event;
}

/** Starts Sentry error reporting; a no-op until `EXPO_PUBLIC_SENTRY_DSN` is set. */
export function initSentry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    beforeSend: scrubSentryEvent,
  });
}

/**
 * Reports an unexpected error (a programming error, or a store failure the user only sees as a
 * generic failure). Expected, user-facing failures (offline, drive_full, permission, ...) are NOT
 * reported: they are not bugs and would spam the project. Reporting never throws.
 */
export function reportError(scope: string, error: unknown): void {
  try {
    Sentry.captureException(error instanceof Error ? error : new Error(String(error)), {
      tags: { scope },
    });
  } catch {
    // Reporting must never break the app.
  }
}
