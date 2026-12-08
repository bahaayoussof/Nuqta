// 001 T040 / T041 on the rendered screens (the repository behind them is covered in
// sign-up.test.tsx): the sign-up "check your email" state with resend + "resent" Toast, and the
// `callback` route — code exchanged once, sign-up handed to completeSignUpConfirmation, no exchange
// while a Google sign-in owns the code, recovery → reset-password, and the expired / used /
// wrong-device error with "request new confirmation email".
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import CallbackScreen from '@/app/(auth)/callback';
import SignUpScreen from '@/app/(auth)/sign-up';
import { Button } from '@/design-system/Button';
import { TextInput } from '@/design-system/TextInput';
import { Toast } from '@/design-system/Toast';
import i18n from '@/i18n';
import * as authRepository from '@/services/auth/authRepository';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, name) => name }));
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockParams: { code?: string; error?: string } = {};
const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    useLocalSearchParams: () => mockParams,
    useRouter: () => mockRouter,
    Redirect: ({ href }: { href: string }) => <RNText>{`redirect:${href}`}</RNText>,
  };
});
const mockGoogle = { signingIn: false };
jest.mock('@/features/auth/useAuth', () => {
  const actual = jest.requireActual('@/features/auth/useAuth');
  return { ...actual, useAuth: () => ({ signingIn: mockGoogle.signingIn, signInErrorKey: null }) };
});

const t = i18n.getFixedT('ar', 'auth');
let tree: ReactTestRenderer | undefined;
let qc: QueryClient | undefined;

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
  qc?.clear();
  jest.restoreAllMocks();
  mockRouter.replace.mockReset();
  mockGoogle.signingIn = false;
  delete mockParams.code;
  delete mockParams.error;
});

async function render(screen: React.ReactElement) {
  // gcTime Infinity: no 5-minute cache timers that keep Jest from exiting after the run.
  qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const client = qc;
  await act(async () => {
    tree = create(<QueryClientProvider client={client}>{screen}</QueryClientProvider>);
  });
  return tree!;
}

async function waitFor(check: () => boolean) {
  for (let i = 0; i < 300 && !check(); i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  expect(check()).toBe(true);
}

const texts = (r: ReactTestRenderer) =>
  r.root.findAll((n) => n.type === Text).map((n) => String(n.props.children));
const button = (r: ReactTestRenderer, label: string) =>
  r.root.findAll((n) => n.type === Button && n.props.label === label);
const pending = () => new Promise<never>(() => undefined);

describe('T040 sign-up: "check your email" state with resend', () => {
  async function submitValidForm() {
    jest
      .spyOn(authRepository, 'signUpWithPassword')
      .mockResolvedValue({ status: 'pending_confirmation' });
    const screen = await render(<SignUpScreen />);
    const values: Record<string, string> = {
      displayName: 'Mona',
      email: 'mona@example.com',
      password: 'correct-horse-9',
      passwordConfirmation: 'correct-horse-9',
    };
    for (const [name, value] of Object.entries(values)) {
      const input = screen.root.find(
        (n) => n.type === TextInput && n.props.label === t(`signUp.fields.${name}`),
      );
      await act(async () => input.props.onChangeText(value));
    }
    await act(async () => button(screen, t('signUp.submit'))[0].props.onPress());
    await waitFor(() => texts(screen).includes(t('signUp.pending.title')));
    return screen;
  }

  test('submit → inline pending state for that email; resend → resent Toast', async () => {
    const resend = jest.spyOn(authRepository, 'resendConfirmationEmail').mockResolvedValue();
    const screen = await submitValidForm();

    expect(texts(screen)).toContain(t('signUp.pending.body', { email: 'mona@example.com' }));
    expect(screen.root.findByType(Toast).props.visible).toBe(false);

    await act(async () => button(screen, t('signUp.pending.resend'))[0].props.onPress());
    await waitFor(() => screen.root.findByType(Toast).props.visible === true);
    expect(resend).toHaveBeenCalledWith({ email: 'mona@example.com' }, expect.anything());
    expect(screen.root.findByType(Toast).props.message).toBe(t('signUp.pending.resent'));
  });

  test('resend rate-limited → inline error, no "resent" Toast', async () => {
    jest
      .spyOn(authRepository, 'resendConfirmationEmail')
      .mockRejectedValue(new authRepository.AuthRepositoryError('rate_limited'));
    const screen = await submitValidForm();

    await act(async () => button(screen, t('signUp.pending.resend'))[0].props.onPress());
    await waitFor(() => texts(screen).includes(t('signUp.pending.errors.rateLimited')));
    expect(screen.root.findByType(Toast).props.visible).toBe(false);
  });
});

describe('T041 callback route', () => {
  test('sign-up link: code exchanged once, then completeSignUpConfirmation; remount does not re-exchange', async () => {
    mockParams.code = 'code-signup-1';
    const exchange = jest
      .spyOn(authRepository, 'exchangeEmailLinkCode')
      .mockResolvedValue({ type: 'signup' });
    const complete = jest
      .spyOn(authRepository, 'completeSignUpConfirmation')
      .mockImplementation(pending); // the hook test covers what follows (session entry)

    const screen = await render(<CallbackScreen />);
    await waitFor(() => complete.mock.calls.length === 1);
    expect(exchange).toHaveBeenCalledTimes(1);
    expect(exchange).toHaveBeenCalledWith({ code: 'code-signup-1' });
    expect(screen.root.findAll((n) => n.props.accessibilityRole === 'alert')).toHaveLength(0);

    await act(async () => tree?.unmount());
    tree = undefined;
    await render(<CallbackScreen />);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  test('Google sign-in in flight: its code is not exchanged here (loading only)', async () => {
    mockGoogle.signingIn = true;
    mockParams.code = 'code-google-1';
    const exchange = jest.spyOn(authRepository, 'exchangeEmailLinkCode');

    const screen = await render(<CallbackScreen />);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(exchange).not.toHaveBeenCalled();
    expect(screen.root.findAll((n) => n.props.accessibilityRole === 'alert')).toHaveLength(0);
  });

  test('recovery link → reset-password', async () => {
    mockParams.code = 'code-recovery-1';
    jest.spyOn(authRepository, 'exchangeEmailLinkCode').mockResolvedValue({ type: 'recovery' });
    const complete = jest.spyOn(authRepository, 'completeSignUpConfirmation');

    const screen = await render(<CallbackScreen />);
    await waitFor(() => texts(screen).includes('redirect:/(auth)/reset-password'));
    expect(complete).not.toHaveBeenCalled();
  });

  test.each([
    ['Supabase ?error= (expired or used link)', { error: 'access_denied' }],
    ['code refused: expired, used or opened on another device', { code: 'code-refused-1' }],
  ])('%s → clear error + "request new confirmation email"', async (_name, params) => {
    Object.assign(mockParams, params);
    jest
      .spyOn(authRepository, 'exchangeEmailLinkCode')
      .mockRejectedValue(new authRepository.AuthRepositoryError('link_expired_or_used'));

    const screen = await render(<CallbackScreen />);
    await waitFor(() => texts(screen).includes(t('callback.errors.linkExpired')));
    const request = button(screen, t('callback.requestConfirmationEmail'));
    expect(request).toHaveLength(1);
    await act(async () => request[0].props.onPress());
    expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/sign-up');
  });
});
