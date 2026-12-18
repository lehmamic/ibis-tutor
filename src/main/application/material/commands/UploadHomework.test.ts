import assert from 'node:assert/strict';
import { test } from 'node:test';

import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { MAX_HOMEWORK_ASK } from '../../../../shared/contracts/material.ts';
import { UploadHomeworkCommand } from './UploadHomework.ts';

const KID = 'kim';
const photo = { name: 'blatt.jpg', bytes: new ArrayBuffer(4) };

test('a homework photo is material of its own kind, with the words of the kid, and its reading starts', async () => {
  const { w, mw, mediator, started } = materialMediator();
  await mediator.send(UploadHomeworkCommand, { kidId: KID, files: [photo], ask: '  Nummer 3 verstehe ich nicht. ' });
  const [entry] = mw.materials.files;
  const job = w.jobs.files.get(entry.jobId)!;
  assert.deepEqual([job.kind, job.status, job.materialId], ['photo-reading', 'running', entry.id]);
  assert.deepEqual(job.homework, { ask: 'Nummer 3 verstehe ich nicht.' });
  assert.deepEqual(started, [job.id]);
});

test('the words of the kid are optional and cut; a photo is needed', async () => {
  const { w, mediator } = materialMediator();
  await mediator.send(UploadHomeworkCommand, { kidId: KID, files: [photo] });
  await mediator.send(UploadHomeworkCommand, { kidId: KID, files: [photo], ask: 'x'.repeat(999) });
  const [without, long] = [...w.jobs.files.values()].filter((j) => j.kind === 'photo-reading');
  assert.deepEqual(without.homework, {});
  assert.equal(long.homework?.ask?.length, MAX_HOMEWORK_ASK);
  await assert.rejects(mediator.send(UploadHomeworkCommand, { kidId: KID, files: [] }), /mindestens eine Datei/);
});
