// The native splash stays up until what comes after it is ready to be used: the tabs hide it once
// they are all drawn and Home shows its data, the start screen and a store error at once.
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

/** The longest it stays after the first layout, whatever the app opens on. */
export const SPLASH_MAX_MS = 3000;

export const hideSplash = () => SplashScreen.hide();

export const hideSplashLater = () => void setTimeout(hideSplash, SPLASH_MAX_MS);

export function useHideSplash(when = true): void {
  useEffect(() => {
    if (when) hideSplash();
  }, [when]);
}
