// 012 T014 (+ T043 variant check): the Account screen per contracts/account-ui.md — order, pencils,
// the تغيير chip, lock reasons, exact sign-in strings, the LTR-isolated email and the decorative
// avatar, for each sign-in method set; the email pencil only for email-only accounts and the pending
// email line (T040, FR-014, FR-016).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Modal, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import AccountScreen from '@/app/(app)/account';
import type { SignInMethod } from '@/features/account/signInMethods';
import { useEmailSentNotice, usePasswordChangedNotice } from '@/features/account/useProfileEdits';
import i18n from '@/i18n';
import ar from '@/i18n/locales/ar/auth.json';

const mockPush = jest.fn();
const mockRequestDeletion = jest.fn();
let mockMethods: SignInMethod[] = [];
let mockPending: string | null = null;

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({ profile: { displayName: 'بهاء', email: 'old@example.com' } }),
}));
jest.mock('@/features/account/useAccountDetails', () => ({
  useAccountDetails: () => ({
    email: 'bahaa@example.com',
    pendingEmail: mockPending,
    signInMethods: mockMethods,
    loaded: true,
  }),
}));
jest.mock('@/features/sync/useSignOutFlow', () => ({
  useSignOutFlow: () => ({ busy: null, start: jest.fn() }),
}));
jest.mock('@/features/sync/SignOutDialogs', () => ({ SignOutDialogs: () => null }));
jest.mock('@/features/auth/useDeleteAccount', () => ({
  useDeleteAccount: () => ({
    confirming: false,
    requestDeletion: mockRequestDeletion,
    cancel: jest.fn(),
    confirm: jest.fn(),
    deleting: false,
    failed: false,
    errorKey: 'account.delete.failed',
  }),
}));

const EMAIL = '⁦bahaa@example.com⁩';
const a = ar.account;

let qc: QueryClient;
let tree: ReactTestRenderer;

const render = async (methods: SignInMethod[]) => {
  mockMethods = methods;
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <AccountScreen />
      </QueryClientProvider>,
    );
  });
};

afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
  mockPush.mockClear();
});

beforeAll(async () => {
  await i18n.changeLanguage('ar');
});

const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const byTestId = (id: string) => tree.root.findAll((n) => n.props.testID === id);
const row = (key: string) => byTestId(`profile-${key}-row`)[0]!;

describe.each<[string, SignInMethod[]]>([
  ['email', ['email']],
  ['google', ['google']],
  ['both', ['google', 'email']],
  ['unknown', []],
])('Account screen — %s', (_, methods) => {
  const google = methods.includes('google');
  const email = methods.includes('email');

  beforeEach(() => render(methods));

  it('renders header, hero, card rows, then the two actions, in order', () => {
    const all = texts();
    const order = [
      a.title,
      'بهاء',
      EMAIL,
      a.displayName,
      a.email,
      a.passwordLabel,
      a.signInMethod.label,
      a.signOut,
      a.delete.action,
    ].map((label) => all.indexOf(label));
    expect(order).not.toContain(-1);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
  });

  it('isolates the email as left-to-right in the hero and the card', () => {
    expect(texts().filter((t) => t === EMAIL)).toHaveLength(2);
  });

  it('shows the exact sign-in method string', () => {
    const key = google && email ? 'both' : google ? 'google' : email ? 'email' : 'unknown';
    expect(texts()).toContain(a.signInMethod[key]);
  });

  it('name pencil always; email pencil only for email-only accounts', async () => {
    const visibleSheetTitles = () =>
      tree.root
        .findAllByType(Modal)
        .filter((m) => m.props.visible)
        .flatMap((m) => m.findAllByType(Text).map((n) => String(n.props.children)));

    const pen = byTestId('profile-name-edit')[0]!;
    expect(pen.props.accessibilityLabel).toBe(a.edit.name);
    await act(async () => pen.props.onPress());
    expect(mockPush).not.toHaveBeenCalled();
    expect(visibleSheetTitles()).toContain(a.nameEdit.title);

    const emailPen = byTestId('profile-email-edit');
    const emailOnly = email && !google;
    expect(emailPen.length > 0).toBe(emailOnly);
    if (emailOnly) {
      expect(emailPen[0]!.props.accessibilityLabel).toBe(a.edit.email);
      await act(async () => emailPen[0]!.props.onPress());
      expect(mockPush).not.toHaveBeenCalled();
      expect(visibleSheetTitles()).toContain(a.emailEdit.title);
    }
  });

  it('email row: Google accounts show and announce the lock reason', () => {
    const reason = a.locked.emailGoogle;
    expect(texts().includes(reason)).toBe(google);
    expect(row('email').props.accessible).toBe(google);
    if (google) expect(row('email').props.accessibilityLabel).toContain(reason);
  });

  it('password row: chip only with email/password; Google-only is locked with its reason', async () => {
    const chip = byTestId('profile-password-edit');
    expect(chip.length > 0).toBe(email);
    if (email) {
      expect(chip[0]!.props.accessibilityLabel).toBe(a.edit.password);
      await act(async () => chip[0]!.props.onPress());
      expect(mockPush).not.toHaveBeenCalled();
      const visibleTitles = tree.root
        .findAllByType(Modal)
        .filter((m) => m.props.visible)
        .flatMap((m) => m.findAllByType(Text).map((n) => String(n.props.children)));
      expect(visibleTitles).toContain(a.passwordEdit.title);
    }
    const lockedOnly = google && !email;
    expect(texts().includes(a.locked.passwordGoogle)).toBe(lockedOnly);
    if (lockedOnly) {
      expect(row('password').props.accessibilityLabel).toContain(a.locked.passwordGoogle);
    }
  });

  it('the avatar is decorative: no badge, no press handler, hidden from accessibility', () => {
    const avatar = byTestId('profile-avatar')[0]!;
    expect(avatar.findAll((n) => typeof n.props.onPress === 'function')).toHaveLength(0);
    const hidden = tree.root.findAll(
      (n) =>
        n.props.importantForAccessibility === 'no-hide-descendants' &&
        n.findAll((m) => m.props.testID === 'profile-avatar').length > 0,
    );
    expect(hidden.length).toBeGreaterThan(0);
  });
});

describe('Account screen password toast (T032, FR-020)', () => {
  it('shows «passwordEdit.changed» once after a successful change, then clears the notice', async () => {
    usePasswordChangedNotice.getState().set(true);
    await render(['email']);
    expect(texts()).toContain(a.passwordEdit.changed);
    expect(usePasswordChangedNotice.getState().pending).toBe(false);
  });
});

describe('Account screen email change (T040, FR-016)', () => {
  afterEach(() => {
    mockPending = null;
  });

  it('no pending line without a pending change', async () => {
    await render(['email']);
    expect(byTestId('profile-email-note')).toHaveLength(0);
  });

  it('a pending change: the confirmed email stays the value, the new one is the pending line', async () => {
    mockPending = 'new@example.com';
    await render(['email']);
    const note = byTestId('profile-email-note')[0]!;
    expect(note.props.children).toBe(a.emailEdit.pending.replace('{{email}}', '⁦new@example.com⁩'));
    expect(texts().filter((t) => t === EMAIL)).toHaveLength(2);
  });

  it('shows «emailEdit.sent» once after a request, then clears the notice', async () => {
    useEmailSentNotice.getState().set(true);
    await render(['email']);
    expect(texts()).toContain(a.emailEdit.sent);
    expect(useEmailSentNotice.getState().pending).toBe(false);
  });
});

describe('Account screen actions (T043, FR-029, FR-029a)', () => {
  beforeEach(() => render(['email']));

  const button = (label: string) =>
    tree.root.find((n) => n.props.label === label && typeof n.props.variant === 'string');

  it('sign out keeps `secondary`; delete is `destructive-text` and only opens the Dialog', async () => {
    expect(button(a.signOut).props.variant).toBe('secondary');
    const remove = button(a.delete.action);
    expect(remove.props.variant).toBe('destructive-text');
    await act(async () => remove.props.onPress());
    expect(mockRequestDeletion).toHaveBeenCalledTimes(1);
  });
});
