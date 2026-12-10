import assert from 'node:assert/strict';
import { test } from 'node:test';

import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { TOO_BIG_UPLOAD } from '../../../../shared/contracts/material.ts';
import { KidError } from '../../../domain/KidError.ts';
import { UploadMaterialCommand } from './UploadMaterial.ts';

const KID = 'kim';

test('an upload keeps its limits and messages, and a failed upload leaves no file', async () => {
  const { mw, mediator, started } = materialMediator();
  const file = (size: number) => ({ name: 'seite.jpg', bytes: new ArrayBuffer(size) });
  await assert.rejects(
    mediator.send(UploadMaterialCommand, { kidId: KID, files: [] }),
    (e) => e instanceof KidError && e.message === 'Wähl mindestens eine Datei.',
  );
  await assert.rejects(
    mediator.send(UploadMaterialCommand, { kidId: KID, files: Array.from({ length: 21 }, () => file(1)) }),
    { message: 'Höchstens 20 Dateien auf einmal.' },
  );
  await assert.rejects(
    mediator.send(UploadMaterialCommand, { kidId: KID, files: Array.from({ length: 5 }, () => file(24_000_000)) }),
    { message: TOO_BIG_UPLOAD },
  );
  await assert.rejects(
    mediator.send(UploadMaterialCommand, { kidId: KID, files: [file(10)], context: { subjectId: 'weg' } }),
    /Fach gibt es nicht mehr/,
  );
  await assert.rejects(
    mediator.send(UploadMaterialCommand, { kidId: KID, files: [{ name: 'brief.docx', bytes: new ArrayBuffer(4) }] }),
    {
      message: 'Nur Fotos (JPG, PNG, HEIC) oder PDF: «brief.docx» geht nicht.',
    },
  );
  assert.deepEqual(mw.store.saved, [], 'a failed upload writes no file');
  assert.deepEqual([mw.materials.files.length, started.length], [0, 0], 'nothing is left behind, nothing starts');
});

test("files uploaded together are one entry with one running job, started after the save, with the page's topic", async () => {
  const { w, mw, mediator, started, order } = materialMediator();
  await mediator.send(UploadMaterialCommand, {
    kidId: KID,
    files: [
      { name: 'a.jpg', bytes: new ArrayBuffer(4) },
      { name: 'b.jpg', bytes: new ArrayBuffer(4) },
    ],
    context: { subjectId: 'fr', topicId: 'tp-a' },
  });
  const [entry] = mw.materials.files;
  assert.deepEqual(entry.files, ['1~a.jpg', '2~b.jpg']);
  assert.deepEqual(mw.store.saved, ['1~a.jpg', '2~b.jpg']);
  const job = w.jobs.files.get(entry.jobId)!;
  assert.deepEqual(
    [job.status, job.materialId, job.subjectId, job.topicId, job.chosen, job.title],
    ['running', entry.id, 'fr', 'tp-a', 'topic', 'a.jpg (+1)'],
  );
  assert.deepEqual(started, [job.id]);
  assert.deepEqual(order, ['commit', 'start']);
});
