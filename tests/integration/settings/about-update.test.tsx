// About's update number: 0.0.0 on the code inside the APK, the update's own number after one, and
// its full id only in what a long press copies (Zaki, Dec 25).
import * as Clipboard from 'expo-clipboard';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import i18n from '@/i18n';

const ID = '019b51c2-7a11-7000-8000-000000000000';

jest.mock('@/features/updates/otaNumber', () => {
  const { runningUpdate } = jest.requireActual('@/features/updates/runningUpdate');
  // As the real one, in a branch that raised the number.
  return { runningOtaNumber: () => (runningUpdate() ? '0.0.2' : '0.0.0') };
});
jest.mock('expo-updates', () => ({
  __esModule: true,
  isEmbeddedLaunch: true,
  updateId: null,
  createdAt: null,
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.1' } },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** What the page shows, and what a long press on the numbers copies. */
async function look() {
  const copy = jest.spyOn(Clipboard, 'setStringAsync').mockResolvedValue(true);
  let tree!: ReactTestRenderer;
  await act(async () => {
    await i18n.changeLanguage('en');
    tree = create(<AboutScreen />);
  });
  const shown = tree.root.findAllByType(Text).map((n) => String(n.props.children));
  await act(async () =>
    tree.root
      .find((n) => n.props?.testID === 'about-numbers' && n.props.onLongPress)
      .props.onLongPress(),
  );
  await act(async () => tree.unmount());
  return { shown, copied: copy.mock.lastCall?.[0] };
}

test('the code inside the APK, then a downloaded update', async () => {
  const before = await look();
  expect(before.shown).toEqual(expect.arrayContaining(['Version: 1.0.1', 'OTA: 0.0.0']));
  expect(before.copied).toBe('Nuqta 1.0.1 · OTA 0.0.0');

  Object.assign(jest.requireMock('expo-updates'), {
    isEmbeddedLaunch: false,
    updateId: ID,
    createdAt: new Date('2026-12-24T12:00:00Z'),
  });
  const after = await look();
  expect(after.shown).toContain('OTA: 0.0.2');
  expect(after.shown.join()).not.toContain('019b51c2');
  expect(after.copied).toBe(`Nuqta 1.0.1 · OTA 0.0.2 · ${ID} · 2026-12-24T12:00:00.000Z`);
});
