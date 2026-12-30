// The export row asks only whether there is anything, without reading the notebook.
import { openLocalHarness } from '../../helpers/localStoreHarness';

test('an empty notebook has no records; one person is enough', async () => {
  const harness = await openLocalHarness();
  try {
    expect(await harness.store.hasRecords()).toBe(false);
    await harness.seedPerson({ name: 'أحمد' });
    expect(await harness.store.hasRecords()).toBe(true);
  } finally {
    harness.close();
  }
});
