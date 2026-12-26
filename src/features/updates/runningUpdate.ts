import * as Updates from 'expo-updates';

import { OTA_COUNT } from './otaNumber';

/** The over-the-air update the app runs now: its id on expo.dev, and when it was made. */
export interface RunningUpdate {
  id: string;
  at: number | null;
}

/** Null on the code that came inside the APK (nothing downloaded since, or a debug build). */
export function runningUpdate(): RunningUpdate | null {
  try {
    if (Updates.isEmbeddedLaunch || !Updates.updateId) return null;
    return { id: Updates.updateId, at: Updates.createdAt?.getTime() ?? null };
  } catch {
    return null;
  }
}

/**
 * Its short number, for About (Zaki, Dec 26): the app's version, then the update's place among that
 * version's updates, "1.1.0.1". The code that came inside the APK, and an update published by hand
 * without the workflow, show the version alone.
 */
export const runningOtaNumber = (version: string): string =>
  runningUpdate() && OTA_COUNT > 0 ? `${version}.${OTA_COUNT}` : version;
