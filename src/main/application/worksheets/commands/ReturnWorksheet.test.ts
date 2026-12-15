import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { z } from 'zod';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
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
      files: [{ name: 'Foto.JPG', bytes: new ArrayBuffer(4) }],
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
      files: [{ name: 'a.jpg', bytes: new ArrayBuffer(4) }],
    }),
    { message: 'Ibis prüft dieses Blatt gerade.' },
  );
  assert.equal(started.length, 1);
  assert.deepEqual(ws.files.scans, [sheet.id + '-scan.jpg'], 'a refused photo is not written');
});

test('a photo that is no picture or PDF is refused for the kid before anything is kept', async () => {
  const { ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await assert.rejects(
    mediator.send(ReturnWorksheetCommand, {
      kidId: KID,
      sheetId: sheet.id,
      files: [{ name: 'brief.docx', bytes: new ArrayBuffer(4) }],
    }),
    (e) => e instanceof KidError && e.message === 'Nur Fotos (JPG, PNG, HEIC) oder PDF.',
  );
  assert.deepEqual([ws.files.scans, ws.worksheets.files.get(sheet.id)?.status], [[], 'created']);
});

test('a returned sheet needs a sheet id and a photo that is not too big', async () => {
  const w = appMediator();
  await assert.rejects(
    w.mediator.send(ReturnWorksheetCommand, {
      kidId: 'kim',
      sheetId: '../x',
      files: [{ name: 'a.jpg', bytes: new ArrayBuffer(1) }],
    }),
    /Invalid input/,
  );
  await assert.rejects(
    w.mediator.send(ReturnWorksheetCommand, {
      kidId: 'kim',
      sheetId: 'ws-1',
      files: [{ name: 'a.jpg', bytes: new ArrayBuffer(26_000_000) }],
    }),
    { message: 'Das Foto ist zu gross.' },
  );
  const withoutBytes = { kidId: 'kim', sheetId: 'ws-1', files: [{ name: 'a.jpg' }] } as unknown as z.input<
    typeof ReturnWorksheetCommand.schema
  >;
  await assert.rejects(
    w.mediator.send(ReturnWorksheetCommand, withoutBytes),
    (e) =>
      !(e instanceof KidError) &&
      /^Invalid input for ReturnWorksheet: files\.0: a photo has its bytes/.test((e as Error).message),
  );
  assert.equal(
    await w.mediator.send(ReturnWorksheetCommand, {
      kidId: 'kim',
      sheetId: 'ws-1',
      files: [{ name: 'a.jpg', bytes: new ArrayBuffer(10) }],
    }),
    true,
  );
});

test('a sheet of several pages comes back with one photo per page, and the check reads them all', async () => {
  const { w, ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  const page = (name: string) => ({ name, bytes: new ArrayBuffer(4) });
  await assert.rejects(
    mediator.send(ReturnWorksheetCommand, {
      kidId: KID,
      sheetId: sheet.id,
      files: ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'].map(page),
    }),
    (e) => e instanceof KidError && e.message === 'Höchstens 4 Fotos, eins pro Seite.',
  );
  await mediator.send(ReturnWorksheetCommand, { kidId: KID, sheetId: sheet.id, files: [page('1.jpg'), page('2.png')] });
  assert.deepEqual(ws.files.scans, [sheet.id + '-scan.jpg', sheet.id + '-scan-2.png']);
  assert.deepEqual(ws.worksheets.files.get(sheet.id)?.scans, ws.files.scans);
  const [job] = [...w.jobs.files.values()].filter((j) => j.kind === 'worksheet-check');
  assert.equal(job.file, sheet.id + '-scan.jpg');
});
