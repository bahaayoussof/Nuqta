// Google authorization for Drive backup. The native module (modules/google-auth) asks Play
// Services for a short-lived access token; it is held in memory only, never stored.
import { NuqtaGoogleAuth, type NuqtaGoogleAuthNative } from '../../../modules/google-auth';

import { BackupError } from './errors';

/** What backup needs on every silent request: the app's hidden Drive folder and the email. */
export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/userinfo.email',
];

/**
 * Asked for when linking: Drive plus the name and photo shown on the Account screen and Home.
 * Silent requests never ask for the profile scope with Drive, so a link granted before it was
 * added keeps backing up (review finding 3, 2026-12-12).
 */
export const LINK_SCOPES = [...DRIVE_SCOPES, 'https://www.googleapis.com/auth/userinfo.profile'];

/** The linked Google account as shown in the app. */
export type GoogleAccount = { email: string; name: string | null; photo: string | null };

const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

export type GoogleAuth = {
  /** Interactive linking: Google's account and consent screens, then the account's email. */
  link(): Promise<GoogleAccount>;
  /** The linked account's email, name and photo, read without asking the user. */
  profile(): Promise<GoogleAccount>;
  /** A valid token without asking the user; `permission` when they must link again. */
  accessToken(): Promise<string>;
  /** After a 401: drops the token so `accessToken` fetches a fresh one. */
  invalidate(token: string): Promise<void>;
  /** Unlink: revokes the app's grant at Google and drops the token. */
  unlink(): Promise<void>;
};

type Fetch = typeof fetch;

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
): GoogleAuth {
  let token: string | null = null;

  const requireNative = () => {
    if (!native) throw new BackupError('setup');
    return native;
  };

  const accessToken = async () => {
    if (token) return token;
    let fresh: string | null;
    try {
      fresh = await requireNative().getAccessToken(DRIVE_SCOPES);
    } catch (e) {
      throw e instanceof BackupError ? e : fromNative(e);
    }
    if (!fresh) throw new BackupError('permission');
    token = fresh;
    return fresh;
  };

  /** Google's userinfo for the token: the email is required, name and photo when shared. */
  const readAccount = async (bearer: string): Promise<GoogleAccount> => {
    let res: Response;
    try {
      res = await fetchImpl(USERINFO_URL, { headers: { Authorization: `Bearer ${bearer}` } });
    } catch (e) {
      throw new BackupError('offline', e);
    }
    if (!res.ok) throw new BackupError(res.status === 401 ? 'permission' : 'generic');
    const info = (await res.json()) as { email?: string; name?: string; picture?: string };
    if (!info.email) throw new BackupError('permission');
    return {
      email: info.email,
      name: info.name?.trim() || null,
      photo: info.picture?.startsWith('https://') ? info.picture : null,
    };
  };

  return {
    async link() {
      let granted: string;
      try {
        granted = (await requireNative().authorize(LINK_SCOPES)).accessToken;
      } catch (e) {
        throw e instanceof BackupError ? e : fromNative(e);
      }
      token = granted;
      return readAccount(granted);
    },
    async profile() {
      // Its own silent request with the profile scope: null when the grant lacks it (an older
      // link), and then the caller shows the email alone. Backup's Drive token is left alone.
      let bearer: string | null;
      try {
        bearer = await requireNative().getAccessToken(LINK_SCOPES);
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
      const current = token ?? (await native?.getAccessToken(DRIVE_SCOPES).catch(() => null));
      token = null;
      if (!current) return;
      // Best effort: unlinking always succeeds on the device even offline.
      await fetchImpl(`${REVOKE_URL}?token=${encodeURIComponent(current)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }).catch(() => undefined);
      await native?.clearToken(current).catch(() => undefined);
    },
  };
}

let shared: GoogleAuth | null = null;
export const googleAuth = (): GoogleAuth => (shared ??= createGoogleAuth());
