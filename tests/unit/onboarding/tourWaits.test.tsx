// The first open after an update can have both a tour left to show and "What's new": the sheet first.
// The backup conflict asks for a decision, so it comes first too (spec 021, finding 3).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import * as backup from '@/features/backup/useBackup';
import { SectionTour } from '@/features/onboarding/SectionTour';
import * as apkUpdate from '@/features/updates/apkUpdate';
import { useCloseWhatsNew } from '@/features/updates/whatsNew';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/features/onboarding/CoachMark', () => ({ CoachMark: () => 'tour' }));

const CloseSheet = () => <Text onPress={useCloseWhatsNew()}>close</Text>;

test("a tour waits until the What's new sheet is closed", async () => {
  await AsyncStorage.clear();
  jest.spyOn(apkUpdate, 'installedVersion').mockReturnValue('1.1.0');
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <CloseSheet />
        <SectionTour
          id="home"
          ready
          steps={[{ target: { current: null }, title: 't', body: 'b' }]}
        />
      </QueryClientProvider>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(JSON.stringify(tree.toJSON())).not.toContain('tour');
  await act(async () => tree.root.findByType(Text).props.onPress());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(JSON.stringify(tree.toJSON())).toContain('tour');
  await act(async () => tree.unmount());
});

describe('the backup conflict', () => {
  const state = (data: unknown) =>
    jest
      .spyOn(backup, 'useBackupState')
      .mockReturnValue({ data, isPending: data === undefined } as never);
  const conflict = { conflict: { createdAt: 0 } };
  const showsTour = async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <QueryClientProvider client={qc}>
          <SectionTour
            id="home"
            ready
            steps={[{ target: { current: null }, title: 't', body: 'b' }]}
          />
        </QueryClientProvider>,
      );
    });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    const shown = JSON.stringify(tree.toJSON()).includes('tour');
    await act(async () => tree.unmount());
    return shown;
  };

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.spyOn(apkUpdate, 'installedVersion').mockReturnValue(null);
  });
  afterEach(() => {
    backup.useConflictSheet.getState().setDismissed(false);
    jest.restoreAllMocks();
  });

  test('a tour waits while it is open, or while it is not known yet', async () => {
    state(undefined);
    expect(await showsTour()).toBe(false);
    state(conflict);
    expect(await showsTour()).toBe(false);
  });

  test('a tour shows once it is put off, or when there is none', async () => {
    state(conflict);
    backup.useConflictSheet.getState().setDismissed(true);
    expect(await showsTour()).toBe(true);
    backup.useConflictSheet.getState().setDismissed(false);
    state({ conflict: null });
    expect(await showsTour()).toBe(true);
  });
});
