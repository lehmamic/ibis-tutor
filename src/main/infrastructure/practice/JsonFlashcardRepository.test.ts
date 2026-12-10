import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-flashcards-');
const storage = await import('../persistence/storage.ts');
const { JsonFlashcardRepository } = await import('./JsonFlashcardRepository.ts');

const KID = 'kim-cards';

test('flashcards change only inside a unit of work and are saved on commit', async () => {
  await storage.writeKidFile(KID, 'flashcards.json', { a: { box: 2, last: '2026-12-01' } });
  const repo = new JsonFlashcardRepository();
  await assert.rejects(repo.load(KID), /only inside a command/);
  repo.begin(KID);
  (await repo.load(KID)).answer('a', true, '2026-12-07');
  assert.equal((await storage.readKidFile(KID, 'flashcards.json', {})).a.box, 2, 'nothing written before commit');
  await repo.commit(KID);
  repo.end(KID);
  assert.deepEqual((await repo.read(KID)).cards, { a: { box: 3, last: '2026-12-07' } });
});
