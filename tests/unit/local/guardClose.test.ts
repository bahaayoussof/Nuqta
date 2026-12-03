// Android SIGSEGV in exsqlite3_finalize: a statement in flight while the database closes.
import { guardClose, LocalStoreError, type Db } from '@/services/local/db';

jest.mock('expo-sqlite', () => ({}));

function setup() {
  const log: string[] = [];
  let finish: () => void = () => undefined;
  const db = {
    getAllAsync: () =>
      new Promise((resolve) => {
        finish = () => {
          log.push('read done');
          resolve([]);
        };
      }),
  } as unknown as Db;
  const guarded = guardClose(db, async () => {
    log.push('closed');
  });
  return { guarded, log, finish: () => finish() };
}

test('close waits for a statement in flight', async () => {
  const { guarded, log, finish } = setup();
  const read = guarded.getAllAsync('SELECT 1');
  const closed = guarded.closeAsync();
  await Promise.resolve();
  expect(log).toEqual([]);
  finish();
  await Promise.all([read, closed]);
  expect(log).toEqual(['read done', 'closed']);
});

test('a call after close rejects and never reaches the native database', async () => {
  const { guarded, log } = setup();
  await guarded.closeAsync();
  await expect(guarded.getAllAsync('SELECT 1')).rejects.toBeInstanceOf(LocalStoreError);
  expect(log).toEqual(['closed']);
});

test('closing twice closes once', async () => {
  const { guarded, log } = setup();
  await Promise.all([guarded.closeAsync(), guarded.closeAsync()]);
  expect(log).toEqual(['closed']);
});
