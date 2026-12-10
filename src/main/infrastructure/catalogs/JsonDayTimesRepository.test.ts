import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-days-');
const storage = await import('../persistence/storage.ts');
const { JsonDayTimesRepository } = await import('./JsonDayTimesRepository.ts');

const KID = 'kim-days';

test('day times change only inside a unit of work and are saved on commit', async () => {
  await storage.writeKidFile(KID, 'days.json', { '2026-12-08': 10 });
  const repo = new JsonDayTimesRepository();
  await assert.rejects(repo.load(KID), /only inside a command/);
  repo.begin(KID);
  (await repo.load(KID)).set({ '2026-12-09': 20 }, '2026-12-07', 40);
  assert.deepEqual(await storage.readKidFile(KID, 'days.json', {}), { '2026-12-08': 10 }, 'nothing before commit');
  await repo.commit(KID);
  repo.end(KID);
  assert.deepEqual((await repo.read(KID)).days, { '2026-12-08': 10, '2026-12-09': 20 });
});
