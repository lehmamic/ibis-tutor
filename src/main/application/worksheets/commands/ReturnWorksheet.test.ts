// ReturnWorksheet.test.ts – Giving a sheet back through the real behaviors: the photo, the job and its start after the save.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { ReturnWorksheetCommand } from './ReturnWorksheet.ts';

const KID = 'kim';

test('giving a sheet back saves the photo and a running job; Claude starts only after the save, and only once', async () => {
  const { w, ws, mediator, started, order } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  order.length = 0;
  assert.equal(
    await mediator.send(ReturnWorksheetCommand, {
      kidId: KID,
      sheetId: sheet.id,
      file: { name: 'Foto.JPG', bytes: new ArrayBuffer(4) },
    }),
    true,
  );
  assert.equal(ws.worksheets.files.get(sheet.id)?.status, 'returned');
  assert.deepEqual(ws.files.scans, [sheet.id + '-scan.jpg']);
  const [job] = [...w.jobs.files.values()].filter((j) => j.kind === 'worksheet-check');
  assert.deepEqual([job.status, job.worksheetId, job.title], ['running', sheet.id, 'Blatt ' + sheet.code]);
  assert.deepEqual(started, [job.id]);
  assert.deepEqual(order, ['commit', 'start']);
  await assert.rejects(
    mediator.send(ReturnWorksheetCommand, {
      kidId: KID,
      sheetId: sheet.id,
      file: { name: 'a.jpg', bytes: new ArrayBuffer(4) },
    }),
    { message: 'Ibis prüft dieses Blatt gerade.' },
  );
  assert.equal(started.length, 1);
});

test('a returned sheet needs a sheet id and a photo that is not too big', async () => {
  const w = appMediator();
  await assert.rejects(
    w.mediator.send(ReturnWorksheetCommand, {
      kidId: 'kim',
      sheetId: '../x',
      file: { name: 'a.jpg', bytes: new ArrayBuffer(1) },
    }),
    /Invalid input/,
  );
  await assert.rejects(
    w.mediator.send(ReturnWorksheetCommand, {
      kidId: 'kim',
      sheetId: 'ws-1',
      file: { name: 'a.jpg', bytes: new ArrayBuffer(26_000_000) },
    }),
    { message: 'Das Foto ist zu gross.' },
  );
  assert.equal(
    await w.mediator.send(ReturnWorksheetCommand, {
      kidId: 'kim',
      sheetId: 'ws-1',
      file: { name: 'a.jpg', bytes: new ArrayBuffer(10) },
    }),
    true,
  );
});
