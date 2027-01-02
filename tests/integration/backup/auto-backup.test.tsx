// Coming back to the app: a failed backup's retries start over (spec 013, T038).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useAutoBackup } from '@/features/backup/useBackup';

const mockReturn = jest.fn(async () => null);
const mockLeave = jest.fn(async () => null);
jest.mock('@/services/backup/backupService', () => ({
  ...jest.requireActual('@/services/backup/backupService'),
  retryOnReturn: () => mockReturn(),
  autoBackupIfDue: () => mockLeave(),
}));

function Probe() {
  useAutoBackup(true);
  return null;
}

test('leaving backs up; coming back starts the retries over', async () => {
  let appGoes: (next: AppStateStatus) => void = () => {};
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appGoes = listener;
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  let tree: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  await act(async () => appGoes('background'));
  expect(mockLeave).toHaveBeenCalledTimes(1);
  expect(mockReturn).not.toHaveBeenCalled();
  await act(async () => appGoes('active'));
  expect(mockReturn).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
  listen.mockRestore();
});
