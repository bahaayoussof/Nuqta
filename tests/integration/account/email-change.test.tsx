// 012 T041 — the email change screen (FR-014–FR-018, R6, R7, analysis C2/U2). Real screen, real
// TanStack client with the app's global error handler, real `useAuth` / `useAccountDetails`; only the
// repository calls are stubbed. `EmailRow` is the Account card fed by the same details query, so a
// request is followed through to the row's pending line.
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EmailChangeScreen from '@/app/(app)/account/email';
import { ProfileCard } from '@/features/account/ProfileCard';
import { editCapabilities } from '@/features/account/signInMethods';
import { useAccountDetails } from '@/features/account/useAccountDetails';
import { useEmailSentNotice } from '@/features/account/useProfileEdits';
import { handleBackendError } from '@/features/auth/routeGuard';
import { authSessionQueryOptions } from '@/features/auth/useAuth';
import i18n from '@/i18n';
import ar from '@/i18n/locales/ar/auth.json';
import sync from '@/i18n/locales/ar/sync.json';
import * as authRepository from '@/services/auth/authRepository';
import * as accountStore from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';
import type { Profile } from '@/types/auth';

const mockBack = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const profile: Profile = {
  id: 'user-1',
  email: 'old@example.com',
  displayName: 'بهاء',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const e = ar.account.emailEdit;
const isolated = (email: string) => `⁦${email}⁩`;

let qc: QueryClient;
let tree: ReactTestRenderer;
const store = { pauseSync: jest.fn(), setProfile: jest.fn() };
/** What the provider holds as `user.new_email`; a request replaces it, as the provider does. */
let serverPending: string | null;
let provider: 'email' | 'google';

function EmailRow() {
  const details = useAccountDetails();
  return (
    <ProfileCard
      name={profile.displayName}
      email={details.email}
      pendingEmail={details.pendingEmail}
      capabilities={editCapabilities(details.signInMethods)}
      onEditName={() => {}}
      onEditEmail={() => {}}
      onChangePassword={() => {}}
    />
  );
}

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

const render = async () => {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <EmailChangeScreen />
        <EmailRow />
      </QueryClientProvider>,
    );
  });
  await flush();
};

beforeEach(async () => {
  await i18n.changeLanguage('ar');
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    mutationCache: new MutationCache({ onError: (error) => handleBackendError(qc, error) }),
  });
  qc.setQueryData(authSessionQueryOptions.queryKey, {
    session: { user: { id: 'user-1' } },
    profile,
  } as never);
  jest.spyOn(accountStore, 'currentStoreOrNull').mockReturnValue(store as never);
  jest.spyOn(syncEngine, 'stop').mockImplementation(() => {});
  serverPending = null;
  provider = 'email';
  jest.spyOn(authRepository, 'getAccountDetails').mockImplementation(async () => ({
    email: profile.email,
    pendingEmail: serverPending,
    user: { identities: [{ provider }], app_metadata: {} } as unknown as User,
  }));
  useEmailSentNotice.getState().set(false);
  mockBack.mockClear();
  store.pauseSync.mockClear();
  store.setProfile.mockClear();
});

afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
  jest.restoreAllMocks();
});

const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const type = (value: string) =>
  act(async () => tree.root.findByType(TextInput).props.onChangeText(value));
const submit = async () => {
  const button = tree.root.find(
    (n) => n.props.label === e.save && typeof n.props.onPress === 'function',
  );
  await act(async () => button.props.onPress());
  await flush();
};
const pendingLines = () =>
  tree.root.findAll((n) => n.props.testID === 'profile-email-note' && typeof n.type !== 'string');
/** The provider's behaviour for a successful request: the new address replaces the pending one. */
const requestSucceeds = () =>
  jest.spyOn(authRepository, 'requestEmailChange').mockImplementation(async (email) => {
    serverPending = email;
    return { pendingEmail: email };
  });
const requestFails = (category: authRepository.AuthErrorCategory) =>
  jest
    .spyOn(authRepository, 'requestEmailChange')
    .mockRejectedValue(new authRepository.AuthRepositoryError(category));

it('shows the caveat before anything is typed or sent (FR-016)', async () => {
  await render();
  expect(texts()).toContain(e.caveat);
  expect(tree.root.findByType(TextInput).props.value).toBe('');
});

it('success: «sent» notice, back, and the row shows the current email plus the pending line', async () => {
  const request = requestSucceeds();
  await render();
  expect(pendingLines()).toHaveLength(0);
  await type('  new@example.com ');
  await submit();
  expect(request).toHaveBeenCalledWith('new@example.com');
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(useEmailSentNotice.getState().pending).toBe(true);

  expect(texts()).toContain(isolated('old@example.com'));
  expect(pendingLines().map((n) => n.props.children)).toEqual([
    e.pending.replace('{{email}}', isolated('new@example.com')),
  ]);
  // R6: nothing about the pending address is stored anywhere.
  expect(store.setProfile).not.toHaveBeenCalled();
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({ profile });
});

it('a second request replaces the pending address (C2): only the latest is shown', async () => {
  requestSucceeds();
  await render();
  await type('first@example.com');
  await submit();
  await type('second@example.com');
  await submit();
  expect(pendingLines().map((n) => n.props.children)).toEqual([
    e.pending.replace('{{email}}', isolated('second@example.com')),
  ]);
  expect(texts().some((t) => t.includes('first@example.com'))).toBe(false);
});

it('validation: same address (any case) and invalid — nothing is sent', async () => {
  const request = jest.spyOn(authRepository, 'requestEmailChange');
  await render();
  await type('OLD@example.com');
  await submit();
  expect(texts()).toContain(e.errors.same);
  await type('not-an-email');
  await submit();
  expect(texts()).toContain(ar.signUp.errors.emailInvalid);
  expect(request).not.toHaveBeenCalled();
});

it.each<[authRepository.AuthErrorCategory, string]>([
  ['email_in_use', e.errors.inUse],
  ['email_invalid', ar.signUp.errors.emailInvalid],
  ['rate_limited', e.errors.rateLimited],
  ['network', sync.errors.needsConnection],
  ['server_error', ar.account.errors.notSaved],
])('%s is shown inline; nothing is pending, nothing stored', async (category, message) => {
  requestFails(category);
  await render();
  await type('new@example.com');
  await submit();
  expect(texts()).toContain(message);
  expect(mockBack).not.toHaveBeenCalled();
  expect(useEmailSentNotice.getState().pending).toBe(false);
  expect(pendingLines()).toHaveLength(0);
  expect(store.pauseSync).not.toHaveBeenCalled();
});

it('session expired mid-edit (U2): sign-in-required copy, global guard ran', async () => {
  requestFails('invalid_session');
  await render();
  await type('new@example.com');
  await submit();
  expect(texts()).toContain(ar.account.errors.signInRequired);
  expect(mockBack).not.toHaveBeenCalled();
  expect(syncEngine.stop).toHaveBeenCalled();
  expect(store.pauseSync).toHaveBeenCalledWith('auth_required');
});

it('a Google account: no email pencil on the row, and a direct visit goes straight back (FR-014)', async () => {
  provider = 'google';
  const request = jest.spyOn(authRepository, 'requestEmailChange');
  await render();
  expect(tree.root.findAll((n) => n.props.testID === 'profile-email-edit')).toHaveLength(0);
  expect(texts()).toContain(ar.account.locked.emailGoogle);
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(request).not.toHaveBeenCalled();
});

it('a Google account opening it directly never sees the form, so nothing can be sent (FR-014)', async () => {
  provider = 'google';
  await render();
  expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  expect(
    tree.root.findAll((n) => n.props.label === e.save && typeof n.props.onPress === 'function'),
  ).toHaveLength(0);
});

it('nothing can be submitted while the sign-in methods are still loading', async () => {
  jest.spyOn(authRepository, 'getAccountDetails').mockImplementation(() => new Promise(() => {}));
  const request = jest.spyOn(authRepository, 'requestEmailChange');
  await render();
  expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  expect(
    tree.root.findAll((n) => n.props.label === e.save && typeof n.props.onPress === 'function'),
  ).toHaveLength(0);
  expect(mockBack).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it('an email-only account stays on the screen', async () => {
  await render();
  expect(mockBack).not.toHaveBeenCalled();
});
