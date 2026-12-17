import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkedWithMissing, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { RemoveWorksheetCommand } from './RemoveWorksheet.ts';
import { ReturnWorksheetCommand } from './ReturnWorksheet.ts';

const KID = 'kim';

test('a sheet not given back disappears with its PDFs, and Ibis is not told', async () => {
  const { ws, mediator, raised } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  const before = raised().length;
  assert.equal(await mediator.send(RemoveWorksheetCommand, { kidId: KID, sheetId: sheet.id }), true);
  assert.equal(ws.worksheets.files.has(sheet.id), false);
  assert.deepEqual(ws.files.pdfs, []);
  assert.equal(raised().length, before);
});

test('a checked sheet goes with its photos, but its session and stars stay', async () => {
  const world = worksheetMediator();
  const { w, ws, mediator } = world;
  const { sheet } = await checkedWithMissing(world);
  const sessions = structuredClone(w.record.sessions);
  const step = w.goals.read(KID).then((g) => g.step('s-1')?.state.result);
  await mediator.send(RemoveWorksheetCommand, { kidId: KID, sheetId: sheet.id });
  assert.equal(ws.worksheets.files.has(sheet.id), false);
  assert.deepEqual(ws.files.scans, []);
  assert.deepEqual(w.record.sessions, sessions);
  assert.deepEqual(await w.goals.read(KID).then((g) => g.step('s-1')?.state.result), await step);
});

test('a sheet Ibis is reading cannot be removed, and an unknown one says so', async () => {
  const { ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await mediator.send(ReturnWorksheetCommand, {
    kidId: KID,
    sheetId: sheet.id,
    files: [{ name: 'a.jpg', bytes: new ArrayBuffer(4) }],
  });
  await assert.rejects(
    mediator.send(RemoveWorksheetCommand, { kidId: KID, sheetId: sheet.id }),
    (e) => e instanceof KidError && /liest dieses Blatt gerade/.test(e.message),
  );
  assert.equal(ws.worksheets.files.get(sheet.id)?.status, 'returned');
  await assert.rejects(mediator.send(RemoveWorksheetCommand, { kidId: KID, sheetId: 'ws-none' }), KidError);
});
