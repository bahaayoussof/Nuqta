import { requireOptionalNativeModule } from 'expo';

/**
 * Google authorization through Play Services' AuthorizationClient (Android). Tokens stay with
 * Play Services; the app keeps them in memory only. Rejections carry a `code`:
 * E_CANCELLED, E_SETUP (DEVELOPER_ERROR: SHA-1 or OAuth client missing), E_NETWORK,
 * E_NO_ACTIVITY, E_UNAVAILABLE, E_NO_SHEET (Google's sheet could not show), E_FAILED.
 */
export type NuqtaGoogleAuthNative = {
  /**
   * Google's sheet of the accounts on the phone, from the bottom (Credential Manager). Resolves with
   * the chosen email and signs nothing in; E_CANCELLED when the user closes it, E_NO_SHEET when it
   * can't show (then use `chooseAccount`). It has no way to add an account: `chooseAccount` does.
   * Missing from an older build.
   */
  chooseAccountInSheet?(webClientId: string): Promise<string>;
  /** Signing out: Google forgets the account chosen in the sheet. Missing from an older build. */
  clearSheetChoice?(): Promise<void>;
  /**
   * Google's list of the accounts on the phone (`AccountPicker`), shown every time, also with one
   * account, with a row that adds an account to the phone. Resolves with the chosen email and signs
   * nothing in; E_CANCELLED when it is closed.
   * Missing from an older build.
   */
  chooseAccount?(): Promise<string>;
  /**
   * Interactive: shows Google's account and consent screens when needed. `grantedScopes` is what
   * the user allowed (Google's consent lets them untick Drive); missing from an older build.
   * With `account` (an email) Google asks for that account and skips the account chooser.
   */
  authorize(
    scopes: string[],
    account?: string | null,
  ): Promise<{ accessToken: string; grantedScopes?: string[] }>;
  /**
   * Silent: null when the user must be asked again (consent removed, account gone). With `account`
   * the token is for that account; without it Google picks one, which may be another on the phone.
   */
  getAccessToken(scopes: string[], account?: string | null): Promise<string | null>;
  /** Drops a cached token so the next request gets a fresh one. */
  clearToken(token: string): Promise<void>;
};

/** Null in Expo Go, on iOS/web and in Jest: the module exists only in a dev or release build. */
export const NuqtaGoogleAuth =
  requireOptionalNativeModule<NuqtaGoogleAuthNative>('NuqtaGoogleAuth');
