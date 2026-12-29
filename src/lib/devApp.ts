import { NuqtaAppUpdater } from '../../modules/app-updater';

/**
 * Nuqta Dev (`com.nuqta.app.dev`, plugins/withDevAppId.js): a test build beside the real app. It
 * takes no updates and sends no crash reports.
 */
export function isDevApp(): boolean {
  try {
    return NuqtaAppUpdater?.packageName?.().endsWith('.dev') ?? false;
  } catch {
    return false;
  }
}
