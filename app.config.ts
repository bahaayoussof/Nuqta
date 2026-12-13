import type { ConfigContext, ExpoConfig } from 'expo/config';

import { colorsDark, colorsLight } from './src/design-system/palette.ts';

/**
 * app.json stays the base config; this only adds the native splash screen so its colours come
 * from the design tokens (010 T016 cold-start fix). The splash is drawn by Android before any
 * app code runs, so it follows the phone's mode; the app's root layout keeps it up until the
 * stored appearance choice is applied (src/app/_layout.tsx).
 */
export default ({ config }: ConfigContext): ExpoConfig =>
  ({
    ...config,
    plugins: [
      ...(config.plugins ?? []),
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
