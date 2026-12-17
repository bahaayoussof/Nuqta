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
  });
  expect(native.asked).toEqual([LINK_SCOPES]);
});

test('reading the profile of an older link fails quietly as permission, the Drive token untouched', async () => {
  const native = olderGrant();
  const auth = createGoogleAuth(native, userinfo({ email: 'me@example.com' }));
  await expect(auth.profile()).rejects.toMatchObject({ code: 'permission' });
  await expect(auth.accessToken()).resolves.toBe('drive-token');
});
