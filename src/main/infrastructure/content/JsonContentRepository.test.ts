import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-content-');
const storage = await import('../persistence/storage.ts');
const { JsonContentRepository } = await import('./JsonContentRepository.ts');

const KID = 'kim-content';
const file = (name: string) => path.join(storage.kidFolder(KID), name);
const word = { id: 'w-1', subject: 'fr', question: 'q', answer: 'a', materialId: 'm-1' };

test('content is changed only inside a unit of work and saved on commit, only the files that changed', async () => {
  await storage.writeKidFile(KID, 'words.json', [word]);
  const repo = new JsonContentRepository();
  await assert.rejects(repo.load(KID), /only inside a command/);

  repo.begin(KID);
  const book = await repo.load(KID);
  assert.equal(await repo.load(KID), book);
  book.moveMaterial('m-1', { subjectId: 'ma' });
  assert.equal((await storage.readKidFile(KID, 'words.json', []))[0].subject, 'fr', 'nothing written before commit');
  await repo.commit(KID);
  repo.end(KID);
  assert.equal((await storage.readKidFile(KID, 'words.json', []))[0].subject, 'ma');
  await assert.rejects(fs.access(file('tasks.json')), 'an unchanged file is not written');

  repo.begin(KID);
  (await repo.load(KID)).usesTopic(() => true);
  const before = await fs.stat(file('words.json'));
  await repo.commit(KID);
  repo.end(KID);
  assert.equal((await fs.stat(file('words.json'))).mtimeMs, before.mtimeMs);
  assert.equal((await repo.read(KID)).words[0].subject, 'ma');
});
