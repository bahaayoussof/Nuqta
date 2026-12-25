import * as Updates from 'expo-updates';

import { OTA_NUMBER } from './otaNumber';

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

/** Its short number, for About: 0.0.0 on the code that came inside the APK. */
export const runningOtaNumber = (): string => (runningUpdate() ? OTA_NUMBER : '0.0.0');
