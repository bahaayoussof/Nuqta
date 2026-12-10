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
        'expo-splash-screen',
        {
          image: './assets/images/icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: colorsLight.background,
          dark: { image: './assets/images/icon.png', backgroundColor: colorsDark.background },
        },
      ],
    ],
  }) as ExpoConfig;
