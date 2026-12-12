import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import WelcomeScreen from '@/app/(auth)/welcome';
import { GoogleLogo } from '@/design-system/GoogleLogo';
import { Wordmark } from '@/design-system/Wordmark';
import { SessionCheckView } from '@/features/auth/SessionCheckView';
import '@/i18n';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));

const mockShowLockedDataNotice = jest.fn<Promise<boolean>, []>();
jest.mock('@/services/local/accountStore', () => ({
  showLockedDataNotice: () => mockShowLockedDataNotice(),
}));

jest.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({
    signInWithGoogle: jest.fn(),
    signingIn: false,
    signInErrorKey: null,
  }),
}));

const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

async function renderWithProviders(el: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 44, left: 0, right: 0, bottom: 34 },
          }}
        >
          {el}
        </SafeAreaProvider>
      </QueryClientProvider>,
    );
  });
  await flush();
  return tree;
}

beforeEach(() => {
  mockPush.mockReset();
  mockShowLockedDataNotice.mockResolvedValue(false);
});

describe('WelcomeScreen (013)', () => {
  it('renders SVG wordmark, tagline, Google button with logo, secondary row, and legal links', async () => {
    const tree = await renderWithProviders(<WelcomeScreen />);
    expect(tree.root.findAllByType(Wordmark)).toHaveLength(1);
    expect(tree.root.findAllByType(GoogleLogo)).toHaveLength(1);

    const texts = tree.root
      .findAllByType(Text)
      .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children));

    expect(texts).toContain('سجّل معاملاتك مع أصحابك، واعرف مين عليه ايه.');
    expect(texts).toContain('كمّل بحساب Google');
    expect(texts).toContain('اعمل حساب');
    expect(texts).toContain('ادخل بالإيميل');
    expect(texts.some((t) => typeof t === 'string' && t.includes('في بيانات محفوظة'))).toBe(false);

    const links = tree.root.findAll(
      (n) => n.type === Text && n.props.accessibilityRole === 'link',
    );
    expect(links).toHaveLength(2);
    links[0].props.onPress();
    links[1].props.onPress();
    expect(mockPush).toHaveBeenNthCalledWith(1, '/(auth)/terms');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/(auth)/privacy');
  });

  it('renders the locked-data notice only when local saved data exists', async () => {
    mockShowLockedDataNotice.mockResolvedValue(true);
    const tree = await renderWithProviders(<WelcomeScreen />);

    const texts = tree.root.findAllByType(Text).map((n) => n.props.children);
    expect(texts).toContain('في بيانات محفوظة على الجهاز ده. ادخل بنفس الحساب عشان تفتحها.');
  });
});

describe('SessionCheckView splash state (013)', () => {
  it('renders the centred Wordmark while resolving the session', async () => {
    const tree = await renderWithProviders(<SessionCheckView failed={false} onRetry={jest.fn()} />);
    expect(tree.root.findAllByType(Wordmark)).toHaveLength(1);
  });
});
