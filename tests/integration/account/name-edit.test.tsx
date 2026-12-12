// 012 T026 — the name edit screen (FR-011–FR-013, R9, R10, analysis U1/U2). Real screen, real
// TanStack client with the app's global error handler; the repository call is stubbed.
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { NameEditSheet } from '@/features/account/AccountEditSheets';
import { handleBackendError } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, useAuth } from '@/features/auth/useAuth';
import i18n from '@/i18n';
import ar from '@/i18n/locales/ar/auth.json';
import en from '@/i18n/locales/en/auth.json';
import sync from '@/i18n/locales/ar/sync.json';
import * as authRepository from '@/services/auth/authRepository';
import * as accountStore from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';
import type { Profile } from '@/types/auth';

const mockClose = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const profile: Profile = {
  id: 'user-1',
  email: 'a@example.com',
  displayName: 'Old Name',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

let qc: QueryClient;
let tree: ReactTestRenderer;
const store = { pauseSync: jest.fn(), setProfile: jest.fn() };

/** Stands in for Home's greeting and the Account screen: both read the name through `useAuth`. */
function Greeting() {
  return <Text testID="greeting">{useAuth().profile?.displayName}</Text>;
}

const render = async (el: ReactElement) => {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        {el}
        <Greeting />
      </QueryClientProvider>,
    );
  });
};

beforeEach(async () => {
  await i18n.changeLanguage('ar');
  // The app's own wiring (src/app/_layout.tsx): every mutation error goes through the guard.
  qc = new QueryClient({
    // Infinity: no 5-minute GC timers left behind to keep Jest from exiting.
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    mutationCache: new MutationCache({ onError: (error) => handleBackendError(qc, error) }),
  });
  qc.setQueryData(authSessionQueryOptions.queryKey, {
    session: { user: { id: 'user-1' } },
    profile,
  } as never);
  jest.spyOn(accountStore, 'currentStoreOrNull').mockReturnValue(store as never);
  jest.spyOn(syncEngine, 'stop').mockImplementation(() => {});
  jest.clearAllMocks();
});

afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
  jest.restoreAllMocks();
});

const input = () => tree.root.findByType(TextInput);
const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const greeting = () => tree.root.findByProps({ testID: 'greeting' }).props.children;
const type = (value: string) => act(async () => input().props.onChangeText(value));
const save = async () => {
  const button = tree.root.find(
    (n) => n.props.testID === 'account-sheet-save' && typeof n.props.onPress === 'function',
  );
  await act(async () => button.props.onPress());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
};
const updateFails = (category: authRepository.AuthErrorCategory) =>
  jest
    .spyOn(authRepository, 'updateDisplayName')
    .mockRejectedValue(new authRepository.AuthRepositoryError(category));

it('prefills the current name; a save updates the greeting and the local store, then closes', async () => {
  const saved = { ...profile, displayName: 'New Name' };
  const update = jest.spyOn(authRepository, 'updateDisplayName').mockResolvedValue(saved);
  await render(<NameEditSheet visible onClose={mockClose} />);
  expect(input().props.value).toBe('Old Name');

  await type('  New Name ');
  await save();

  expect(update).toHaveBeenCalledWith('New Name');
  expect(greeting()).toBe('New Name');
  expect(store.setProfile).toHaveBeenCalledWith(saved);
  expect(mockClose).toHaveBeenCalledTimes(1);
});

it.each([
  ['', ar.signUp.errors.displayNameRequired],
  ['a'.repeat(101), ar.signUp.errors.displayNameTooLong],
])('%j is blocked with the sign-up message', async (value, message) => {
  const update = jest.spyOn(authRepository, 'updateDisplayName');
  await render(<NameEditSheet visible onClose={mockClose} />);
  await type(value);
  await save();
  expect(texts()).toContain(message);
  expect(update).not.toHaveBeenCalled();
});

it('offline: needs-connection, the old name stays', async () => {
  updateFails('network');
  await render(<NameEditSheet visible onClose={mockClose} />);
  await type('New Name');
  await save();
  expect(texts()).toContain(sync.errors.needsConnection);
  expect(greeting()).toBe('Old Name');
  expect(mockClose).not.toHaveBeenCalled();
});

it('server error: not saved, the old name stays, a retry works', async () => {
  updateFails('server_error');
  await render(<NameEditSheet visible onClose={mockClose} />);
  await type('New Name');
  await save();
  expect(texts()).toContain(ar.account.errors.notSaved);
  expect(greeting()).toBe('Old Name');

  jest
    .spyOn(authRepository, 'updateDisplayName')
    .mockResolvedValue({ ...profile, displayName: 'New Name' });
  await save();
  expect(greeting()).toBe('New Name');
  expect(mockClose).toHaveBeenCalledTimes(1);
});

it('session expired mid-edit (U2): sign-in-required copy, old name, global guard ran', async () => {
  updateFails('invalid_session');
  await render(<NameEditSheet visible onClose={mockClose} />);
  await type('New Name');
  await save();

  expect(texts()).toContain(ar.account.errors.signInRequired);
  expect(greeting()).toBe('Old Name');
  expect(mockClose).not.toHaveBeenCalled();
  // handleBackendError: engine stopped, sync paused `auth_required`, session entry session-less.
  expect(syncEngine.stop).toHaveBeenCalled();
  expect(store.pauseSync).toHaveBeenCalledWith('auth_required');
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({
    session: null,
    profile,
  });
});

it('language switch mid-edit (U1): typed text stays, labels change', async () => {
  await render(<NameEditSheet visible onClose={mockClose} />);
  await type('Typed');
  expect(texts()).toContain(ar.account.nameEdit.title);

  await act(async () => {
    await i18n.changeLanguage('en');
  });
  expect(input().props.value).toBe('Typed');
  expect(texts()).toContain(en.account.nameEdit.title);
});
