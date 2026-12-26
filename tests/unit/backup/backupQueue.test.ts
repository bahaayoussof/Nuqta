// Review Dec 23, item 5: a restart for an update or an APK install waits for the backup that
// leaving the app starts, instead of cutting it off halfway.
import { backupsSettled, exclusive } from '@/services/backup/backupQueue';

test('waits for a backup queued later in the same turn, and for one queued after it', async () => {
  const order: string[] = [];
  let finish!: () => void;
  const settled = backupsSettled().then(() => order.push('settled'));
  // The app's other background listener queues its backup right after the caller's.
  void exclusive(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  ).then(() => {
    order.push('first');
    void exclusive(async () => {
      order.push('second');
    });
  });
  await new Promise((r) => setTimeout(r, 0));
  expect(order).toEqual([]);
  finish();
  await settled;
  expect(order).toEqual(['first', 'second', 'settled']);
});

test('a failed backup does not stop the wait', async () => {
  void exclusive(async () => {
    throw new Error('offline');
  }).catch(() => undefined);
  await expect(backupsSettled()).resolves.toBeUndefined();
});
