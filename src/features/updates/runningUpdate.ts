import * as Updates from 'expo-updates';

/** The over-the-air update the app runs now: the start of its id on expo.dev, and when it was made. */
export interface RunningUpdate {
  id: string;
  at: number | null;
}

/** Null on the code that came inside the APK (nothing downloaded since, or a debug build). */
export function runningUpdate(): RunningUpdate | null {
  try {
    if (Updates.isEmbeddedLaunch || !Updates.updateId) return null;
    return { id: Updates.updateId.slice(0, 8), at: Updates.createdAt?.getTime() ?? null };
  } catch {
    return null;
  }
}
