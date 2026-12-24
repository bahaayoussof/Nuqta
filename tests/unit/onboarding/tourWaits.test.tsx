// The first open after an update can have both a tour left to show and "What's new": the sheet first.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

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
  jest.spyOn(apkUpdate, 'installedVersion').mockReturnValue('1.0.2');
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
