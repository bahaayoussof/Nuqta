import { runningUpdate } from './runningUpdate';

/**
 * The number of the over-the-air update this code ships in (Zaki, Dec 25), shown in About.
 *
 * Raise it by hand in every branch that publishes an update: 0.0.1, then 0.0.2, and so on. The
 * "OTA update" workflow publishes nothing while it is 0.0.0, or when an earlier update for the same
 * APKs already had it. Put it back to 0.0.0 when `version` in app.json goes up for a new APK.
 */
export const OTA_NUMBER = '0.0.0';

/** What the user has: 0.0.0 on the code that came inside the APK, whatever that code says. */
export const runningOtaNumber = (): string => (runningUpdate() ? OTA_NUMBER : '0.0.0');
