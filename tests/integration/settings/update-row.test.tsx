// Settings' update row (1.2.0, Zaki Dec 27): every stage of the drawing, from the update stores.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ActivityIndicator, Text } from 'react-native';

import { useApkUpdate } from '@/features/updates/apkUpdate';
import * as apkUpdate from '@/features/updates/apkUpdate';
import { useAppUpdate } from '@/features/updates/appUpdate';
import * as appUpdate from '@/features/updates/appUpdate';
import * as checkNow from '@/features/updates/checkNow';
import { UpdateRow } from '@/features/updates/UpdateRow';
import i18n from '@/i18n';

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }));

let tree: ReactTestRenderer;
const otaStart = useAppUpdate.getState();
const apkStart = useApkUpdate.getState();

beforeEach(async () => {
  await act(async () => void (await i18n.changeLanguage('ar')));
});
afterEach(async () => {
  await act(async () => tree.unmount());
  useAppUpdate.setState(otaStart, true);
  useApkUpdate.setState(apkStart, true);
  jest.restoreAllMocks();
});

const render = () =>
  act(async () => {
    tree = create(<UpdateRow version="1.2.0" />);
  });
const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const press = (label: string) =>
  act(async () => {
    tree.root
      .find(
        (n) =>
          n.props?.accessibilityRole === 'button' &&
          typeof n.props.onPress === 'function' &&
          n.findAllByType(Text).some((t) => t.props.children === label),
      )
      .props.onPress();
  });
const VERSION = 'الإصدار \u20661.2.0\u2069';

test('at rest: the version and the words that check', async () => {
  await render();
  expect(texts()).toEqual([VERSION, 'بحث عن تحديث']);
});

test.each([
  ['nothing new', true, ['انت على أحدث نسخة', 'بحث عن تحديث']],
  ['no answer', false, ['معرفناش نبحث، اتأكد من النت', 'حاول تاني']],
])('a check that finds %s', async (_, answered, after) => {
  let answer!: (ok: boolean) => void;
  jest.spyOn(checkNow, 'canCheckForUpdates').mockReturnValue(true);
  jest
    .spyOn(checkNow, 'checkForUpdatesNow')
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render();
  await press('بحث عن تحديث');
  expect(texts()).toEqual([VERSION, 'بيبحث…']);
  await act(async () => answer(answered));
  expect(texts()).toEqual([VERSION, ...after]);
});

test('a build that cannot check says so', async () => {
  const check = jest.spyOn(checkNow, 'checkForUpdatesNow');
  await render();
  await press('بحث عن تحديث');
  expect(texts()).toContain('البحث مش شغال في النسخة دي');
  expect(check).not.toHaveBeenCalled();
});

test('an update too big for mobile data: Update downloads it', async () => {
  const download = jest.spyOn(appUpdate, 'downloadLargeUpdate').mockResolvedValue();
  useAppUpdate.setState({ phase: 'large' });
  await render();
  expect(texts()).toEqual([VERSION, 'في تحديث جديد', 'تحديث']);
  await press('تحديث');
  expect(download).toHaveBeenCalled();
});

test('downloaded over the air: Restart applies it', async () => {
  const restart = jest.spyOn(appUpdate, 'restartForAppUpdate').mockResolvedValue();
  useAppUpdate.setState({ phase: 'ready' });
  await render();
  expect(texts()).toEqual([VERSION, 'التحديث جاهز', 'إعادة التشغيل']);
  expect(restart).not.toHaveBeenCalled();
  await press('إعادة التشغيل');
  expect(restart).toHaveBeenCalled();
});

test('a new APK: Update, then a ring around the icon, then Install', async () => {
  const download = jest.spyOn(apkUpdate, 'downloadApkUpdate').mockResolvedValue();
  const install = jest.spyOn(apkUpdate, 'applyApkUpdate').mockResolvedValue();
  useApkUpdate.setState({ phase: 'available' });
  await render();
  await press('تحديث');
  expect(download).toHaveBeenCalled();
  await act(async () => useApkUpdate.setState({ phase: 'downloading', percent: 62 }));
  expect(texts()).toEqual([VERSION, 'جاري التحميل 62%']);
  // The ring is drawn to 62% of its way round.
  const dashes = tree.root
    .findAll((n) => typeof n.props?.strokeDasharray === 'string')
    .map((n) => n.props.strokeDasharray.split(' ').map(Number));
  expect(dashes[0][0] / dashes[0][1]).toBeCloseTo(0.62);
  expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
  await act(async () => useApkUpdate.setState({ phase: 'downloaded' }));
  await press('تثبيت');
  expect(install).toHaveBeenCalled();
});

test('over the air there is no percent: the ring spins and nothing is at the row end', async () => {
  useAppUpdate.setState({ phase: 'downloading' });
  await render();
  expect(texts()).toEqual([VERSION, 'جاري التحميل']);
  expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(1);
  expect(tree.root.findAll((n) => n.props?.testID === 'update-ring').length).toBeGreaterThan(0);
});

test('a failed download offers Try again', async () => {
  const retry = jest.spyOn(appUpdate, 'retryAppUpdate').mockResolvedValue();
  useAppUpdate.setState({ phase: 'failed' });
  await render();
  await press('حاول تاني');
  expect(retry).toHaveBeenCalled();
});
