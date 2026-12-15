import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleMethod } from '../../../../test/fakes/methods.ts';
import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-learning-');
const storage = await import('../persistence/storage.ts');
const { JsonLearningStateRepository } = await import('./JsonLearningStateRepository.ts');

const KID = 'kim-learning';

test('learning states change only inside a unit of work and are saved on commit', async () => {
  await storage.writeKidFile(KID, 'learning.json', { a: { box: 2, streak: 0, last: '2026-12-01' } });
  const repo = new JsonLearningStateRepository();
  await assert.rejects(repo.load(KID), /only inside a command/);
  repo.begin(KID);
  (await repo.load(KID)).record({
    answers: [{ itemId: 'a', correct: true }],
    topics: [{ method: sampleMethod, items: [{ id: 'a', kind: 'word', level: 1 }] }],
    today: '2026-12-07',
  });
  assert.equal((await storage.readKidFile(KID, 'learning.json', {})).a.streak, 0, 'nothing written before commit');
  await repo.commit(KID);
  repo.end(KID);
  assert.deepEqual((await repo.read(KID)).states, { a: { box: 1, streak: 1, last: '2026-12-07', top: 2 } });
});
