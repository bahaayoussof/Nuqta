// 012 T033 — the password change screen (FR-019–FR-021, R8, analysis U2). Real screen, real TanStack
// client with the app's global error handler; the repository call is stubbed. The Google-only
// locked row (no chip, lock reason) is covered in account-screen.test.tsx.
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PasswordChangeScreen from '@/app/(app)/account/password';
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

const mockBack = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }));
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
        <PasswordChangeScreen />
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
    (n) => n.props.label === ar.account.passwordEdit.save && typeof n.props.onPress === 'function',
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
  expect(mockBack).not.toHaveBeenCalled();
  expect(usePasswordChangedNotice.getState().pending).toBe(false);
  expect(store.pauseSync).not.toHaveBeenCalled();
});

it('success: sends current + new, goes back with the toast notice, the session stays', async () => {
  const change = jest.spyOn(authRepository, 'changePassword').mockResolvedValue();
  await fill('old-secret', 'new-secret', 'new-secret');
  await submit();
  expect(change).toHaveBeenCalledWith({ currentPassword: 'old-secret', newPassword: 'new-secret' });
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(usePasswordChangedNotice.getState().pending).toBe(true);
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toEqual(SESSION);
});

it('session expired mid-edit (U2): sign-in-required copy, unchanged, global guard ran', async () => {
  changeFails('invalid_session');
  await fill('old-secret', 'new-secret', 'new-secret');
  await submit();
  expect(texts()).toContain(ar.account.errors.signInRequired);
  expect(mockBack).not.toHaveBeenCalled();
  expect(syncEngine.stop).toHaveBeenCalled();
  expect(store.pauseSync).toHaveBeenCalledWith('auth_required');
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({ session: null });
});

describe('the route is gated by the sign-in methods (FR-021, PR #33 review)', () => {
  const saveButtons = () =>
    tree.root.findAll(
      (n) =>
        n.props.label === ar.account.passwordEdit.save && typeof n.props.onPress === 'function',
    );

  const rerender = async () => {
    await act(async () => tree.unmount());
    // A fresh visit: the details are fetched again for this test's account.
    qc.removeQueries({ queryKey: ['auth', 'accountDetails'] });
    mockBack.mockClear();
    await renderScreen();
  };

  it('an email account stays and sees the form', () => {
    expect(mockBack).not.toHaveBeenCalled();
    expect(saveButtons().length).toBeGreaterThan(0);
  });

  it('a Google-only account opening it directly goes straight back and never sees the form', async () => {
    providers = ['google'];
    const change = jest.spyOn(authRepository, 'changePassword');
    await rerender();
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    expect(saveButtons()).toHaveLength(0);
    expect(change).not.toHaveBeenCalled();
  });

  it('a Google + email account may change its password', async () => {
    providers = ['google', 'email'];
    await rerender();
    expect(mockBack).not.toHaveBeenCalled();
    expect(saveButtons().length).toBeGreaterThan(0);
  });

  it('nothing can be submitted while the sign-in methods are still loading', async () => {
    jest.spyOn(authRepository, 'getAccountDetails').mockImplementation(() => new Promise(() => {}));
    await rerender();
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    expect(saveButtons()).toHaveLength(0);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('details that cannot be read send the user back', async () => {
    jest
      .spyOn(authRepository, 'getAccountDetails')
      .mockRejectedValue(new authRepository.AuthRepositoryError('invalid_session'));
    await rerender();
    expect(saveButtons()).toHaveLength(0);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
