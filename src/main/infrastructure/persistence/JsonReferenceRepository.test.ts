import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-references-');
const storage = await import('./storage.ts');
const { JsonReferenceRepository } = await import('./JsonReferenceRepository.ts');

const KID = 'kim-references';
const source = { materialId: 'm1' };
const onA = (id: string) => id === 'tp-1';

test('a sheet version is saved on commit and read back', async () => {
  const repo = new JsonReferenceRepository();
  repo.begin(KID);
  (await repo.load(KID)).addVersion(
    {
      id: 'rf-1',
      subject: 'ma',
      topicId: 'tp-1',
      jobId: 'j1',
      created: '2026-12-16',
      by: 'parents',
      lessonIds: ['l1'],
      restart: false,
      draft: {
        title: 'Brüche',
        mainSource: { ...source, label: 'Buch' },
        blocks: [{ type: 'rule', text: 'Merksatz', source }],
        missing: [],
        dropped: 0,
      },
    },
    onA,
  );
  await repo.commit(KID);
  repo.end(KID);
  const sheet = (await repo.read(KID)).ready(onA);
  assert.deepEqual([sheet.id, sheet.versions[0].title, sheet.versions[0].lessonIds], ['rf-1', 'Brüche', ['l1']]);
});

test('a missing or broken file reads as no sheets', async () => {
  const repo = new JsonReferenceRepository();
  assert.deepEqual((await repo.read('nobody')).list(), []);
  await storage.writeKidFile(KID, 'references.json', []);
  await fs.writeFile(path.join(storage.kidFolder(KID), 'references.json'), '{ broken');
  assert.deepEqual((await repo.read(KID)).list(), []);
});
