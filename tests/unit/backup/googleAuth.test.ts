// Google authorization scopes (review finding 3, 2026-12-12): linking asks for Drive, email and the
// profile (name, photo); every silent request for backup asks for Drive and email only, so a link
// granted before the profile scope was added keeps backing up.
import type { NuqtaGoogleAuthNative } from '../../../modules/google-auth';
import { createGoogleAuth, DRIVE_SCOPES, LINK_SCOPES } from '@/services/backup/googleAuth';

const PROFILE = 'https://www.googleapis.com/auth/userinfo.profile';

/** Play Services as an older link sees it: Drive and email granted, the profile scope not. */
function olderGrant(): NuqtaGoogleAuthNative & { asked: string[][] } {
  const asked: string[][] = [];
  return {
    asked,
    authorize: jest.fn(async (scopes: string[]) => {
      asked.push(scopes);
      return { accessToken: 'linked' };
    }),
    getAccessToken: jest.fn(async (scopes: string[]) => {
      asked.push(scopes);
      return scopes.includes(PROFILE) ? null : 'drive-token';
    }),
    clearToken: jest.fn(async () => undefined),
  };
}

const userinfo = (body: object) =>
  jest.fn(async () => ({ ok: true, status: 200, json: async () => body }) as unknown as Response);

test('silent requests leave out the profile scope', () => {
  expect(DRIVE_SCOPES).not.toContain(PROFILE);
  expect(LINK_SCOPES).toEqual([...DRIVE_SCOPES, PROFILE]);
});

test('an older link still gets a Drive token without being asked again', async () => {
  const native = olderGrant();
  const auth = createGoogleAuth(native, userinfo({}));
  await expect(auth.accessToken()).resolves.toBe('drive-token');
  expect(native.asked).toEqual([DRIVE_SCOPES]);
});

test('linking asks for the profile and returns the name and photo', async () => {
  const native = olderGrant();
  const fetchImpl = userinfo({
    email: 'me@example.com',
    name: ' Zaki ',
    picture: 'https://lh3.example/p.jpg',
  });
  const auth = createGoogleAuth(native, fetchImpl);
  await expect(auth.link()).resolves.toEqual({
    email: 'me@example.com',
    name: 'Zaki',
    photo: 'https://lh3.example/p.jpg',
    driveGranted: true, // an older native build reports no scopes: all granted
  });
  expect(native.asked).toEqual([LINK_SCOPES]);
});

test('link: a userinfo fetch that throws a non-network TypeError is generic, not offline', async () => {
  const native = olderGrant();
  const fetchImpl = jest.fn(async () => {
    throw new TypeError("Cannot read properties of undefined (reading 'email')");
  });
  const auth = createGoogleAuth(native, fetchImpl);
  await expect(auth.link()).rejects.toMatchObject({ code: 'generic' });
});

// --- Drive permission asked at sign-in (2026-12-17) ----------------------------------------------

const EMAIL = 'https://www.googleapis.com/auth/userinfo.email';
const DRIVE_FILE = 'https://www.googleapis.com/auth/drive.file';

/** Google's consent screen where the user allows the email and leaves Drive unticked. */
function driveUnticked(): NuqtaGoogleAuthNative {
  return {
    authorize: jest.fn(async (scopes: string[]) => ({
      accessToken: 'email-only',
      grantedScopes: scopes.filter((s) => s !== DRIVE_FILE),
    })),
    getAccessToken: jest.fn(async () => null), // Drive would need the consent screen
    clearToken: jest.fn(async () => undefined),
  };
}

test('sign-in asks for the email and Drive together, in one consent screen', async () => {
  const native = olderGrant();
  await createGoogleAuth(native, userinfo({ email: 'me@example.com' })).link();
  expect(native.authorize).toHaveBeenCalledTimes(1);
  expect(native.asked[0]).toEqual(expect.arrayContaining([EMAIL, DRIVE_FILE]));
});

test('Drive left unticked: sign-in still completes, and no Drive token is kept', async () => {
  const native = driveUnticked();
  const auth = createGoogleAuth(native, userinfo({ email: 'me@example.com' }));
  await expect(auth.link()).resolves.toMatchObject({
    email: 'me@example.com',
    driveGranted: false,
  });
  // Backup asks Play Services silently and gets nothing: "needs permission", no screen.
  await expect(auth.accessToken()).rejects.toMatchObject({ code: 'permission' });
  expect(native.authorize).toHaveBeenCalledTimes(1);
});

test('turning it on while Drive stays unticked counts as closing the screen', async () => {
  const native = driveUnticked();
  const auth = createGoogleAuth(native, userinfo({ email: 'me@example.com' }));
  await expect(auth.reconsent()).rejects.toMatchObject({ code: 'cancelled' });
  expect(native.authorize).toHaveBeenCalledTimes(1);
});

test('reading the profile of an older link fails quietly as permission, the Drive token untouched', async () => {
  const native = olderGrant();
  const auth = createGoogleAuth(native, userinfo({ email: 'me@example.com' }));
  await expect(auth.profile()).rejects.toMatchObject({ code: 'permission' });
  await expect(auth.accessToken()).resolves.toBe('drive-token');
});

// --- Unlink revokes the grant (M2) ---------------------------------------------------------------

const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

test('unlink revokes the token in the POST body, never in the URL', async () => {
  const native = olderGrant();
  const calls: { url: string; init?: unknown }[] = [];
  const fetchImpl = jest.fn(async (url: string, init?: unknown) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({}) } as unknown as Response;
  });
  const auth = createGoogleAuth(native, fetchImpl);
  await auth.accessToken(); // the Drive token of the older grant
  await auth.unlink();

  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe(REVOKE_URL);
  expect(calls[0].url).not.toContain('token');
  const init = calls[0].init as {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  };
  expect(init.method).toBe('POST');
  expect(init.headers?.['Content-Type']).toBe('application/x-www-form-urlencoded');
  expect(init.body).toBe('token=drive-token');
  expect(native.clearToken).toHaveBeenCalledWith('drive-token');
});

test('unlink with no token revokes nothing', async () => {
  const native: NuqtaGoogleAuthNative = {
    authorize: jest.fn(async () => ({ accessToken: 'x' })),
    getAccessToken: jest.fn(async () => null),
    clearToken: jest.fn(async () => undefined),
  };
  const fetchImpl = jest.fn(async () => ({ ok: true, status: 200 }) as unknown as Response);
  const auth = createGoogleAuth(native, fetchImpl);
  await auth.unlink();
  expect(fetchImpl).not.toHaveBeenCalled();
  expect(native.clearToken).not.toHaveBeenCalled();
});

test('unlink still succeeds on the device when the revoke request fails', async () => {
  const native = olderGrant();
  const fetchImpl = jest.fn(async () => {
    throw new TypeError('Network request failed');
  });
  const auth = createGoogleAuth(native, fetchImpl);
  await auth.accessToken();
  await expect(auth.unlink()).resolves.toBeUndefined();
  expect(native.clearToken).toHaveBeenCalledWith('drive-token');
});
