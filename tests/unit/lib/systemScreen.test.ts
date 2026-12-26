// Android screens the app opens over itself are not the user leaving (the first export was lost to
// an update restarting the app under the folder picker).
import { AppState, type AppStateStatus } from 'react-native';

import { expectSystemScreen, systemScreenOpen, withSystemScreen } from '@/lib/systemScreen';

test('open until the call answers, also when it fails or two overlap', async () => {
  let done!: () => void;
  const first = withSystemScreen(() => new Promise<void>((r) => (done = r)));
  await expect(withSystemScreen(() => Promise.reject(new Error('closed')))).rejects.toThrow();
  expect(systemScreenOpen()).toBe(true);
  done();
  await first;
  expect(systemScreenOpen()).toBe(false);
});

test('a screen with no answer counts until the app is next in front', () => {
  let handler: ((s: AppStateStatus) => void) | undefined;
  const remove = jest.fn();
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, h) => {
    handler = h as (s: AppStateStatus) => void;
    return { remove };
  });
  expectSystemScreen();
  handler!('background');
  expect(systemScreenOpen()).toBe(true);
  handler!('active');
  expect(systemScreenOpen()).toBe(false);
  expect(remove).toHaveBeenCalledTimes(1);
  spy.mockRestore();
});
