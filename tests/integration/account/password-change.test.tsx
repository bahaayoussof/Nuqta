// 012 T033 — the password change screen (FR-019–FR-021, R8, analysis U2). Real screen, real TanStack
// client with the app's global error handler; the repository call is stubbed. The Google-only
// locked row (no chip, lock reason) is covered in account-screen.test.tsx.
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PasswordChangeSheet } from '@/features/account/AccountEditSheets';
import { usePasswordChangedNotice } from '@/features/account/useProfileEdits';
import { handleBackendError } from '@/features/auth/routeGuard';
import { authSessionQueryOptions } from '@/features/auth/useAuth';
import i18n from '@/i18n';
import ar from '@/i18n/locales/ar/auth.json';
import common from '@/i18n/locales/ar/common.json';
import sync from '@/i18n/locales/ar/sync.json';
import * as authRepository from '@/services/auth/authRepository';
import * as accountStore from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

const mockClose = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const SESSION = { session: { user: { id: 'user-1' } }, profile: { id: 'user-1' } };
let qc: QueryClient;
let tree: ReactTestRenderer;
const store = { pauseSync: jest.fn(), setProfile: jest.fn() };
/** The account's sign-in methods as the details query reports them. */
let providers: string[] = ['email'];

const detailsFor = (methods: string[]) => ({
  email: 'me@example.com',
  pendingEmail: null,
  user: {
    identities: methods.map((provider) => ({ provider })),
    app_metadata: {},
  } as unknown as User,
});

const renderScreen = async () => {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <PasswordChangeSheet visible onClose={mockClose} />
      </QueryClientProvider>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
};

beforeEach(async () => {
  await i18n.changeLanguage('ar');
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    mutationCache: new MutationCache({ onError: (error) => handleBackendError(qc, error) }),
  });
  qc.setQueryData(authSessionQueryOptions.queryKey, SESSION as never);
  jest.spyOn(accountStore, 'currentStoreOrNull').mockReturnValue(store as never);
  jest.spyOn(syncEngine, 'stop').mockImplementation(() => {});
  usePasswordChangedNotice.getState().set(false);
  jest.clearAllMocks();
  providers = ['email'];
  jest
    .spyOn(authRepository, 'getAccountDetails')
    .mockImplementation(async () => detailsFor(providers));
  await renderScreen();
});

afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
  jest.restoreAllMocks();
});

const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const fill = async (current: string, next: string, again: string) => {
  const [a, b, c] = tree.root.findAllByType(TextInput);
  await act(async () => {
    a!.props.onChangeText(current);
    b!.props.onChangeText(next);
    c!.props.onChangeText(again);
  });
};
const submit = async () => {
  const button = tree.root.find(
    (n) => n.props.testID === 'account-sheet-save' && typeof n.props.onPress === 'function',
  );
  await act(async () => button.props.onPress());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
};
const changeFails = (category: authRepository.AuthErrorCategory) =>
  jest
    .spyOn(authRepository, 'changePassword')
    .mockRejectedValue(new authRepository.AuthRepositoryError(category));

it('three secure fields, labelled current / new / again', () => {
  const inputs = tree.root.findAllByType(TextInput);
  expect(inputs).toHaveLength(3);
  expect(inputs.every((input) => input.props.secureTextEntry)).toBe(true);
  for (const label of [
    ar.account.passwordEdit.current,
    ar.account.passwordEdit.new,
    ar.account.passwordEdit.confirm,
  ]) {
    expect(texts()).toContain(label);
  }
});

it('each field has its own eye toggle; showing one never reveals the others', async () => {
  const toggles = () =>
    tree.root.findAll(
      (n) =>
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function' &&
        [common.passwordToggle.show, common.passwordToggle.hide].includes(
          n.props.accessibilityLabel,
        ),
    );
  const secure = () => tree.root.findAllByType(TextInput).map((n) => n.props.secureTextEntry);
  expect(toggles().map((n) => n.props.accessibilityLabel)).toEqual([
    common.passwordToggle.show,
    common.passwordToggle.show,
    common.passwordToggle.show,
  ]);

  await act(async () => toggles()[1]!.props.onPress());
  expect(secure()).toEqual([true, false, true]);
  expect(toggles().map((n) => n.props.accessibilityLabel)).toEqual([
    common.passwordToggle.show,
    common.passwordToggle.hide,
    common.passwordToggle.show,
  ]);

  await act(async () => toggles()[1]!.props.onPress());
  expect(secure()).toEqual([true, true, true]);
});

it('validation: current required, too short, mismatch — nothing is sent', async () => {
  const change = jest.spyOn(authRepository, 'changePassword');
  await fill('', '12345', '54321');
  await submit();
  expect(texts()).toContain(ar.account.passwordEdit.errors.currentRequired);
  await fill('old', '12345', '54321');
  await submit();
  expect(texts()).toContain(ar.signUp.errors.passwordTooShort.replace('{{min}}', '6'));
  await fill('old', 'secret1', 'secret2');
  await submit();
  expect(texts()).toContain(ar.signUp.errors.passwordMismatch);
  expect(change).not.toHaveBeenCalled();
});

it.each<[authRepository.AuthErrorCategory, string]>([
  ['wrong_current_password', ar.account.passwordEdit.errors.wrongCurrent],
  ['same_password', ar.account.passwordEdit.errors.same],
  ['weak_password', ar.signUp.errors.weakPassword],
  ['network', sync.errors.needsConnection],
  ['server_error', ar.account.errors.notSaved],
])('%s is shown inline and nothing changes', async (category, message) => {
  changeFails(category);
  await fill('old-secret', 'new-secret', 'new-secret');
  await submit();
  expect(texts()).toContain(message);
  expect(mockClose).not.toHaveBeenCalled();
  expect(usePasswordChangedNotice.getState().pending).toBe(false);
  expect(store.pauseSync).not.toHaveBeenCalled();
});

it('success: sends current + new, closes with the toast notice, the session stays', async () => {
  const change = jest.spyOn(authRepository, 'changePassword').mockResolvedValue();
  await fill('old-secret', 'new-secret', 'new-secret');
  await submit();
  expect(change).toHaveBeenCalledWith({ currentPassword: 'old-secret', newPassword: 'new-secret' });
  expect(mockClose).toHaveBeenCalledTimes(1);
  expect(usePasswordChangedNotice.getState().pending).toBe(true);
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toEqual(SESSION);
});

it('session expired mid-edit (U2): sign-in-required copy, unchanged, global guard ran', async () => {
  changeFails('invalid_session');
  await fill('old-secret', 'new-secret', 'new-secret');
  await submit();
  expect(texts()).toContain(ar.account.errors.signInRequired);
  expect(mockClose).not.toHaveBeenCalled();
  expect(syncEngine.stop).toHaveBeenCalled();
  expect(store.pauseSync).toHaveBeenCalledWith('auth_required');
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({ session: null });
});
