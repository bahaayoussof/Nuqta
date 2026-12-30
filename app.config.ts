import type { ConfigContext, ExpoConfig } from 'expo/config';

import { colorsDark, colorsLight } from './src/theme/palette.ts';

/**
 * app.json stays the base config; this adds the native splash screen so its colours come from
 * the design tokens (010 T016 cold-start fix), and the EAS Update settings. The splash is drawn by
 * Android before any app code runs, so it follows the phone's mode; the app's root layout keeps it
 * up until the stored appearance choice is applied (src/app/_layout.tsx).
 *
 * EAS Update (OTA, Dec 18): kept here, not in app.json, because an app.json change on master
 * starts the release workflow.
 * - runtimeVersion `fingerprint`: a hash of everything native (dependencies, plugins, this config
 *   minus the version, see fingerprint.config.js). An update only reaches APKs with the same
 *   native side, so a JS update can never land on an APK that lacks a native module it needs.
 * - checkAutomatically `NEVER`: only the native side is told not to check by itself — the JS
 *   layer still checks (hourly, and when the app comes to the foreground) and downloads on its
 *   own: on Wi-Fi every update downloads in the background with no tap; on mobile data it waits
 *   on Home's card, which shows its size and a Download button. APKs 1.0.0 cannot tell the
 *   network apart, so there an update up to 10 MB downloads by itself and a bigger one waits on
 *   the card (an update whose size cannot be read downloads by itself too, so a hot fix never
 *   waits on a size check). Once downloaded, the app restarts on it when the user leaves the app
 *   from a tab (src/features/updates/appUpdate.ts).
 * - Code signing (audit M3) is off for now (owner, 2026-12-19): EAS Update code signing needs a
 *   Production or Enterprise Expo plan, and an APK that embeds the certificate rejects every
 *   unsigned update. The public certificate stays at `certs/code-signing-certificate.pem` (the
 *   private key is the EXPO_UPDATES_PRIVATE_KEY repo secret) for when the plan allows it.
 */
const projectId = (config: Partial<ExpoConfig>): string =>
  (config.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? '';

export default ({ config }: ConfigContext): ExpoConfig =>
  ({
    ...config,
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      url: `https://u.expo.dev/${projectId(config)}`,
      checkAutomatically: 'NEVER',
      fallbackToCacheTimeout: 0,
      // A local Nuqta Dev release never takes the real app's updates (plugins/withDevAppId.js).
      ...(process.env.NUQTA_DEV_RELEASE === '1' ? { enabled: false } : {}),
    },
    plugins: [
      ...(config.plugins ?? []),
      // Sentry (audit L8): native crash reporting and source-map upload in EAS builds. The upload
      // needs SENTRY_AUTH_TOKEN in the EAS environment; the org and project are not secrets.
      [
        '@sentry/react-native/expo',
        { url: 'https://de.sentry.io/', organization: '0a087956f70f', project: 'nuqta' },
      ],
      [
        'expo-font',
        {
          android: {
            fonts: [
              {
                fontFamily: 'Tajawal',
                fontDefinitions: [
                  {
                    path: './assets/fonts/Tajawal/Tajawal-Regular.ttf',
                    weight: 400,
                  },
                  {
                    path: './assets/fonts/Tajawal/Tajawal-Medium.ttf',
                    weight: 500,
                  },
                  {
                    path: './assets/fonts/Tajawal/Tajawal-Bold.ttf',
                    weight: 700,
                  },
                ],
              },
            ],
          },
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/images/icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: colorsLight.background,
          // No dark image: Android falls back to the light one, so the same logo is not shipped twice.
          dark: { backgroundColor: colorsDark.background },
        },
      ],
    ],
  }) as ExpoConfig;
