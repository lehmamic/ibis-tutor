import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-lessons-');
const storage = await import('./storage.ts');
const { JsonLessonRepository } = await import('./JsonLessonRepository.ts');

const KID = 'kim-lessons';
const source = { materialId: 'm1' };

test('a lesson is saved on commit and read back', async () => {
  const repo = new JsonLessonRepository();
  repo.begin(KID);
  (await repo.load(KID)).add({
    id: 'l1',
    subject: 'ma',
    topicId: 'tp-1',
    jobId: 'j1',
    created: '2026-12-16',
    by: 'parents',
    title: 'Brüche',
    objective: 'Brüche addieren',
    purpose: 'Prüfung',
    afterwards: 'Brüche addieren',
    mainSource: { ...source, label: 'Buch' },
    blocks: [{ type: 'text', text: 'Erklärung', source }],
    missing: [],
    dropped: 0,
  });
  await repo.commit(KID);
  repo.end(KID);
  assert.equal((await repo.read(KID)).ready('l1').title, 'Brüche');
});

test('a missing or broken file reads as no lessons', async () => {
  const repo = new JsonLessonRepository();
  assert.deepEqual((await repo.read('nobody')).list(), []);
  await storage.writeKidFile(KID, 'lessons.json', []);
  await fs.writeFile(path.join(storage.kidFolder(KID), 'lessons.json'), '{ broken');
  assert.deepEqual((await repo.read(KID)).list(), []);
  await fs.writeFile(path.join(storage.kidFolder(KID), 'lessons.json'), JSON.stringify([{ id: 'x' }, 7]));
  assert.deepEqual((await repo.read(KID)).list(), []);
});
