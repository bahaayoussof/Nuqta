// Improvement 8: the About screen says which over-the-air update runs, or that none was installed.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import i18n from '@/i18n';

jest.mock('expo-updates', () => ({
  __esModule: true,
  isEmbeddedLaunch: true,
  updateId: null,
  createdAt: null,
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

async function texts() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    await i18n.changeLanguage('en');
    tree = create(<AboutScreen />);
  });
  const found = tree.root.findAllByType(Text).map((n) => String(n.props.children));
  await act(async () => tree.unmount());
  return found;
}

test('the code inside the APK, then a downloaded update', async () => {
  expect(await texts()).toContain('No updates since it was installed');
  Object.assign(jest.requireMock('expo-updates'), {
    isEmbeddedLaunch: false,
    updateId: '019b51c2-7a11-7000-8000-000000000000',
    createdAt: new Date(2026, 11, 24, 12),
  });
  expect(await texts()).toContain('Update 019b51c2 24 December 2026');
});
