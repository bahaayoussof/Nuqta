// Google authorization for Drive backup. The native module (modules/google-auth) asks Play
// Services for a short-lived access token; it is held in memory only, never stored.
import { NuqtaGoogleAuth, type NuqtaGoogleAuthNative } from '../../../modules/google-auth';

import { withSystemScreen } from '@/lib/systemScreen';
import { TimeoutError, withTimeout } from '@/lib/timeout';

import { readBackupState } from './deviceState';
import { BackupError, isNetworkFailure } from './errors';

/**
 * What backup needs on every silent request: the files the app created in Drive (its "Nuqta"
 * folder and the backups in it) and the email.
 */
export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
];

/**
 * Asked for when linking: Drive plus the name and photo shown on the Account screen and Home.
 * Silent requests never ask for the profile scope with Drive, so a link granted before it was
 * added keeps backing up (review finding 3, 2026-12-12).
 */
export const LINK_SCOPES = [...DRIVE_SCOPES, 'https://www.googleapis.com/auth/userinfo.profile'];

/**
 * The Google Cloud project's "Web application" OAuth client. Google asks for it to show its sheet of
 * accounts; it is public, not a secret (never put the client's secret in the app). This is its only
 * place; empty, linking opens Google's list instead.
 *
 * It was made for the old Supabase sign-in (Oct 15) and must STAY in Google Cloud (project Nuqta,
 * Clients, "Nuqta") when that sign-in is cleaned up: without it the sheet stops showing.
 */
export const GOOGLE_WEB_CLIENT_ID =
  '477208043099-r2g3rmr0evc3iof8jcp919ud9a8jcfom.apps.googleusercontent.com';

/**
 * Where the user chooses the account to link: Google's `sheet` (the link button), or its older
 * `list`, which can also add an account to the phone ("another or new account").
 */
export type AccountSource = 'sheet' | 'list';

const DRIVE_FILE = 'https://www.googleapis.com/auth/drive.file';

/** The linked Google account as shown in the app. */
export type GoogleAccount = { email: string; name: string | null; photo: string | null };

/** Sign-in's answer: the account, and whether the user allowed Drive on Google's consent screen. */
export type LinkedAccount = GoogleAccount & { driveGranted: boolean };

const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
/** A request to Google that never answers must not hold the backup queue (audit Dec 24, #7). */
const REQUEST_TIMEOUT_MS = 30 * 1000;
/** Forgetting the sheet's choice is a call inside the phone: signing out never waits long for it. */
const CLEAR_TIMEOUT_MS = 3 * 1000;

export type GoogleAuth = {
  /**
   * Sign-in: the Google accounts on the phone every time (`from`: the sheet unless told otherwise),
   * then Google's consent screen for the chosen one, asking for the email and Drive together. A user
   * who unticks Drive is still signed in (`driveGranted: false`); closing either screen is
   * `cancelled`.
   */
  link(from?: AccountSource): Promise<LinkedAccount>;
  /** The linked account's email, name and photo, read without asking the user. */
  profile(): Promise<GoogleAccount>;
  /** A valid token without asking the user; `permission` when they must link again. */
  accessToken(): Promise<string>;
  /** After a 401: drops the token so `accessToken` fetches a fresh one. */
  invalidate(token: string): Promise<void>;
  /** Google's consent screen again; `cancelled` when Drive is still not allowed. */
  reconsent(): Promise<void>;
  /** Unlink: revokes the app's grant at Google and drops the token. */
  unlink(): Promise<void>;
};

type Fetch = typeof fetch;
type Userinfo = { email?: string; name?: string; picture?: string };

function fromNative(e: unknown): BackupError {
  const code = (e as { code?: string } | null)?.code;
  switch (code) {
    case 'E_CANCELLED':
      return new BackupError('cancelled', e);
    case 'E_SETUP':
      return new BackupError('setup', e);
    case 'E_NETWORK':
      return new BackupError('offline', e);
    case 'E_UNAVAILABLE':
      return new BackupError('unavailable', e);
    default:
      return new BackupError('generic', e);
  }
}

export function createGoogleAuth(
  native: NuqtaGoogleAuthNative | null = NuqtaGoogleAuth,
  fetchImpl: Fetch = fetch,
  /** The account backups go to (null = none linked): every request after linking names it. */
  linkedEmail: () => Promise<string | null> = async () => null,
  webClientId: string = GOOGLE_WEB_CLIENT_ID,
): GoogleAuth {
  let token: string | null = null;

  const requireNative = () => {
    if (!native) throw new BackupError('setup');
    return native;
  };

  /**
   * A token without asking the user, for the linked account by name: with two Google accounts on
   * the phone Google could otherwise pick the other one, and the backup would land in its Drive
   * (audit Dec 24, #36). If Google does not know the account by that name (an alias), the unnamed
   * request is tried once and used only when its token really belongs to the linked email.
   */
  const silentToken = async (scopes: string[]): Promise<string | null> => {
    const source = requireNative();
    const email = await linkedEmail();
    if (!email) return source.getAccessToken(scopes);
    let named: string | null = null;
    let failure: unknown = null;
    try {
      named = await source.getAccessToken(scopes, email);
    } catch (e) {
      if (fromNative(e).code !== 'generic') throw e;
      failure = e;
    }
    if (named) return named;
    const unnamed = await source.getAccessToken(scopes).catch(() => null);
    if (unnamed) {
      const owner = await readAccount(unnamed);
      if (owner.email.toLowerCase() === email.toLowerCase()) return unnamed;
    }
    if (failure) throw failure;
    return null;
  };

  const accessToken = async () => {
    if (token) return token;
    let fresh: string | null;
    try {
      fresh = await silentToken(DRIVE_SCOPES);
    } catch (e) {
      throw e instanceof BackupError ? e : fromNative(e);
    }
    if (!fresh) throw new BackupError('permission');
    token = fresh;
    return fresh;
  };

  /** Google's userinfo for the token: the email is required, name and photo when shared. */
  const readAccount = async (bearer: string): Promise<GoogleAccount> => {
    let res: { ok: boolean; status: number; info: Userinfo };
    try {
      res = await withTimeout(REQUEST_TIMEOUT_MS, async (signal) => {
        const answer = await fetchImpl(USERINFO_URL, {
          headers: { Authorization: `Bearer ${bearer}` },
          signal,
        });
        const info = answer.ok ? ((await answer.json()) as Userinfo) : {};
        return { ok: answer.ok, status: answer.status, info };
      });
    } catch (e) {
      if (e instanceof TimeoutError) throw new BackupError('busy', e);
      // Only a failed connection is 'offline': a bug in the request is 'generic'.
      throw new BackupError(isNetworkFailure(e) ? 'offline' : 'generic', e);
    }
    if (!res.ok) {
      if (res.status === 401) throw new BackupError('permission');
      throw new BackupError(res.status === 429 || res.status >= 500 ? 'busy' : 'generic');
    }
    const { info } = res;
    if (!info.email) throw new BackupError('permission');
    return {
      email: info.email,
      name: info.name?.trim() || null,
      photo: info.picture?.startsWith('https://') ? info.picture : null,
    };
  };

  /**
   * Google's account and consent screens for every scope the app uses. The token is kept for
   * backup only when Drive was allowed; an older native build reports no scopes: all granted.
   * `account` is the one chosen from the list when linking, and the linked email when asking again.
   */
  const authorize = async (account: string | null) => {
    let result: { accessToken: string; grantedScopes?: string[] };
    try {
      result = await withSystemScreen(() => requireNative().authorize(LINK_SCOPES, account));
    } catch (e) {
      throw e instanceof BackupError ? e : fromNative(e);
    }
    const driveGranted = result.grantedScopes?.includes(DRIVE_FILE) ?? true;
    token = driveGranted ? result.accessToken : null;
    return { bearer: result.accessToken, driveGranted };
  };

  /**
   * Which account to link. Asked every time: left to itself Google goes back to the account it used
   * last, so after signing out there was no way to another one (Zaki, Dec 25). Closing the sheet is a
   * cancel and is never asked again by itself; a sheet that can't show (no account on the phone,
   * prompts turned off in Google's settings) opens the list. An older native build has neither:
   * null, and Google picks as before.
   */
  const chooseAccount = async (from: AccountSource): Promise<string | null> => {
    const source = requireNative();
    if (from === 'sheet' && webClientId && source.chooseAccountInSheet) {
      try {
        return await withSystemScreen(() => source.chooseAccountInSheet!(webClientId));
      } catch (e) {
        const failure = fromNative(e);
        if (failure.code === 'cancelled') throw failure;
        // Nothing the user can act on, but a debug build says why the list opened instead.
        if (__DEV__ && process.env.NODE_ENV !== 'test') {
          console.warn(`[google-sheet] ${(e as Error | null)?.message ?? 'not shown'}`);
        }
      }
    }
    if (!source.chooseAccount) return null;
    try {
      return await withSystemScreen(() => source.chooseAccount!());
    } catch (e) {
      throw fromNative(e);
    }
  };

  return {
    async link(from = 'sheet') {
      const { bearer, driveGranted } = await authorize(await chooseAccount(from));
      return { ...(await readAccount(bearer)), driveGranted };
    },
    async reconsent() {
      if (!(await authorize(await linkedEmail())).driveGranted) throw new BackupError('cancelled');
    },
    async profile() {
      // Its own silent request with the profile scope: null when the grant lacks it (an older
      // link), and then the caller shows the email alone. Backup's Drive token is left alone.
      let bearer: string | null;
      try {
        bearer = await silentToken(LINK_SCOPES);
      } catch (e) {
        throw e instanceof BackupError ? e : fromNative(e);
      }
      if (!bearer) throw new BackupError('permission');
      return readAccount(bearer);
    },
    accessToken,
    async invalidate(stale) {
      if (token === stale) token = null;
      await native?.clearToken(stale).catch(() => undefined);
    },
    async unlink() {
      // First and best effort, also with no token to revoke: the next sheet starts fresh.
      await withTimeout(CLEAR_TIMEOUT_MS, async () => native?.clearSheetChoice?.()).catch(
        () => undefined,
      );
      const current = token ?? (native ? await silentToken(DRIVE_SCOPES).catch(() => null) : null);
      token = null;
      if (!current) return;
      // Best effort: unlinking always succeeds on the device even offline. The token goes in
      // the POST body (M2), never in the URL: a URL is logged by proxies and server logs.
      await withTimeout(REQUEST_TIMEOUT_MS, (signal) =>
        fetchImpl(REVOKE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `token=${encodeURIComponent(current)}`,
          signal,
        }),
      ).catch(() => undefined);
      await native?.clearToken(current).catch(() => undefined);
    },
  };
}

let shared: GoogleAuth | null = null;
export const googleAuth = (): GoogleAuth =>
  (shared ??= createGoogleAuth(
    undefined,
    undefined,
    async () => (await readBackupState()).linkedEmail,
  ));
