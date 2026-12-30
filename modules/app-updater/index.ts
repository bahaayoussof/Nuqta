import { requireOptionalNativeModule } from 'expo';

/**
 * Nuqta's own APK updates (Android PackageInstaller), plus the installed version and the kind of
 * network. `installApk` rejections carry a `code`: E_CANCELLED (the user declined), E_BUSY,
 * E_INSTALL, E_UNAVAILABLE. `downloadApk` ones: E_UNAVAILABLE (no download service), E_CANCELLED
 * (removed from outside), E_DOWNLOAD.
 */
export type NuqtaAppUpdaterNative = {
  /** The installed APK's version (versionName), e.g. "1.0.1". An OTA update does not change it. */
  versionName(): string | null;
  /**
   * The installed app's id: "com.nuqta.app", or "com.nuqta.app.dev" for Nuqta Dev. APKs built
   * before this landed (up to 1.1.0) have no such function.
   */
  packageName?(): string;
  /** The app that installed Nuqta: "com.android.vending" for Google Play. */
  installerPackageName(): string | null;
  /** Wi-Fi or another network that is not metered. */
  isUnmeteredNetwork(): boolean;
  /**
   * Whether the phone has a network with internet access (OS network state: an active network
   * with NET_CAPABILITY_INTERNET; VALIDATED is not required). Needs a native rebuild to exist.
   */
  isOnline(): boolean;
  /**
   * SHA-256 hex of the file at this file:// path, streamed natively (8 KiB chunks, no
   * JavaScript copy of the file). Needs a native rebuild to exist: APKs built before this
   * landed have no such function, and the caller must treat its absence as "cannot verify".
   */
  sha256File(path: string): Promise<string>;
  /** The user has allowed Nuqta to install apps (Settings > Install unknown apps). */
  canRequestPackageInstalls(): boolean;
  /** Android 12+ and allowed: an update installs with no confirmation screen. */
  canInstallSilently(): boolean;
  /** Opens Settings > Install unknown apps for Nuqta. */
  openInstallPermissionSettings(): void;
  /**
   * Shows a confirmation screen kept while the app was in the background, then settles like
   * `installApk` with that install's final result; 'none' when there is nothing to show any more.
   */
  confirmPendingInstall(): Promise<'success' | 'pending_user_action' | 'none'>;
  /**
   * Downloads through Android's DownloadManager to this file:// path, taking up a download of the
   * same title if there is one. It goes on while the app is in the background or closed. APKs
   * built before this landed (up to 1.1.0) have none of these four.
   */
  downloadApk(url: string, destination: string, title: string): Promise<void>;
  /** A download with this title is running, waiting or finished. */
  hasDownload(title: string): boolean;
  /** Bytes of that download so far, or -1 when there is none. */
  downloadedBytes(title: string): number;
  /** Drops every download of this app, with its file. */
  clearDownloads(): void;
  /** Installs the APK at this file:// path. Android stops the app while it replaces it. */
  installApk(path: string): Promise<'success' | 'pending_user_action'>;
};

/** Null in Expo Go, in Jest, and in APKs built before this module (1.0.0). */
export const NuqtaAppUpdater =
  requireOptionalNativeModule<NuqtaAppUpdaterNative>('NuqtaAppUpdater');
