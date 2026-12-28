// Zaki, Dec 28 (picture 63): the notifications ask is one card with the two kinds by name, no
// icons, Turn on and Not now side by side, and a centred title with no ✕.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { NotificationsAskSheet } from '@/features/notifications/NotificationsAskSheet';
import { useNotificationsAsk } from '@/features/notifications/useNotifications';
import { loadNotificationPrefs } from '@/services/notifications/notificationPrefs';

import { notificationsState, resetNotificationsMock } from '../../mocks/notifications';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer;

beforeEach(async () => {
  resetNotificationsMock();
  useNotificationsAsk.setState({ visible: true });
  const qc = new QueryClient();
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <NotificationsAskSheet />
      </QueryClientProvider>,
    );
  });
});
afterEach(() => act(async () => tree.unmount()));

const texts = () =>
  tree.root
    .findAllByType(Text)
    .map((n) => n.props.children)
    .filter((c): c is string => typeof c === 'string');

test('a centred title, the two kinds by name, no icons, no ✕', () => {
  expect(texts()).toEqual(
    expect.arrayContaining(['تشغّل الإشعارات؟', 'تحديث جديد', 'تذكير بعمل نسخة']),
  );
  const title = tree.root.findAllByType(Text).find((n) => n.props.children === 'تشغّل الإشعارات؟')!;
  expect(JSON.stringify(title.props.style)).toContain('"textAlign":"center"');
  expect(tree.root.findAllByType(Icon)).toHaveLength(0);
});

test('Not now and Turn on side by side; Turn on asks Android and turns them on', async () => {
  const labels = tree.root.findAllByType(Button).map((b) => b.props.label);
  expect(labels).toEqual(['مش دلوقتي', 'تشغيل']);
  const turnOn = tree.root.findAllByType(Button)[1];
  await act(async () => turnOn.props.onPress());
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(useNotificationsAsk.getState().visible).toBe(false);
  expect(notificationsState.permission.granted).toBe(true);
  expect((await loadNotificationPrefs()).enabled).toBe(true);
});

test('Not now only closes it: Android is not asked', async () => {
  await act(async () => tree.root.findAllByType(Button)[0].props.onPress());
  expect(useNotificationsAsk.getState().visible).toBe(false);
  expect(notificationsState.permission.status).toBe('undetermined');
  expect((await loadNotificationPrefs()).asked).toBe(true);
});

// Zaki, Dec 28 (pictures 66, 68): the two rows sit close together, each with a dot at its start.
test('the rows are tight, 8 above and below each, with a dot before each name', () => {
  expect(
    tree.root.findAllByProps({ testID: 'notifications-ask-dot' }).filter((n) => n.type === View),
  ).toHaveLength(2);
  const row = tree.root.findAllByType(Text).find((n) => n.props.children === 'تحديث جديد')!.parent!;
  const box = row.type === View ? row : row.parent!;
  expect(StyleSheet.flatten(box.props.style).paddingVertical).toBe(8);
});
