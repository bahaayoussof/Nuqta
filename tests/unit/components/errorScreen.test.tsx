// Audit Dec 24, #12: an error while drawing a screen closed the whole app. It now shows a message
// in the screen's place, with Try again and the way to Home, and is reported.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { LayoutError, ScreenError } from '@/components/ErrorScreen';
import i18n from '@/i18n';

let mockPathname = '/person/1';
const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({
  usePathname: () => mockPathname,
  router: { dismissTo: (href: string) => mockDismissTo(href) },
}));
const mockReport = jest.fn();
jest.mock('@/services/diagnostics/sentry', () => ({
  reportError: (...args: unknown[]) => mockReport(...args),
}));

let tree: ReactTestRenderer | undefined;
beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
});

const show = (el: React.ReactElement) =>
  act(async () => {
    tree = create(el);
  });
const texts = () => tree!.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const buttons = () => tree!.root.findAllByType(Button);

const error = new Error('boom');
const retry = jest.fn(async () => undefined);

test('a broken screen says so, is reported once, and offers Try again and Home', async () => {
  mockPathname = '/person/1';
  await show(<ScreenError error={error} retry={retry} />);
  expect(texts()).toContain(i18n.t('common:crash.title'));
  expect(texts()).not.toContain('boom');
  expect(mockReport.mock.calls).toEqual([['render', error]]);

  expect(buttons().map((b) => b.props.label)).toEqual([
    i18n.t('common:crash.retry'),
    i18n.t('common:crash.home'),
  ]);
  await act(async () => buttons()[0].props.onPress());
  expect(retry).toHaveBeenCalledTimes(1);
  await act(async () => buttons()[1].props.onPress());
  expect(mockDismissTo).toHaveBeenCalledWith('/');
});

test('Home itself, or a broken layout, offers only Try again', async () => {
  mockPathname = '/';
  await show(<ScreenError error={error} retry={retry} />);
  expect(buttons().map((b) => b.props.label)).toEqual([i18n.t('common:crash.retry')]);
  await act(async () => tree!.unmount());
  await show(<LayoutError error={error} retry={retry} />);
  expect(buttons().map((b) => b.props.label)).toEqual([i18n.t('common:crash.retry')]);
});
