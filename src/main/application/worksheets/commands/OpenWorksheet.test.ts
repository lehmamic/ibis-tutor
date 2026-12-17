import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkedWithMissing, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { OpenWorksheetCommand } from './OpenWorksheet.ts';

const KID = 'kim';

test('opening the sheet marks it printed once; the solution sheet does not', async () => {
  const { ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  ws.opened.length = 0;
  await mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: sheet.id, part: 'solutions' });
  assert.equal(ws.worksheets.files.get(sheet.id)?.printedAt, undefined);
  await mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: sheet.id });
  const printed = ws.worksheets.files.get(sheet.id)?.printedAt;
  assert.ok(printed);
  await mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: sheet.id, part: 'sheet' });
  assert.equal(ws.worksheets.files.get(sheet.id)?.printedAt, printed);
  assert.deepEqual(ws.opened, [sheet.id + '-solutions.pdf', sheet.id + '.pdf', sheet.id + '.pdf']);
});

test('a missing solution sheet of an older sheet is made before it opens', async () => {
  const { ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  ws.files.pdfs.splice(ws.files.pdfs.indexOf(sheet.id + '-solutions'), 1);
  await mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: sheet.id, part: 'solutions' });
  assert.ok(ws.files.pdfs.includes(sheet.id + '-solutions'));
  assert.equal(ws.opened.at(-1), sheet.id + '-solutions.pdf');
});

test('a photo of a returned sheet opens by its page', async () => {
  const world = worksheetMediator();
  const { ws, mediator } = world;
  const { sheet } = await checkedWithMissing(world);
  await mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: sheet.id, part: 'scan', page: 1 });
  assert.equal(ws.opened.at(-1), 'worksheets/' + sheet.id + '-scan.jpg');
  await assert.rejects(
    mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: sheet.id, part: 'scan', page: 3 }),
    /Foto gibt es nicht/,
  );
});

test('a bad worksheet id is rejected and nothing is opened', async () => {
  const { ws, mediator } = worksheetMediator();
  await assert.rejects(
    mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: '../x' }),
    /worksheet id looks like ws-/,
  );
  assert.deepEqual(ws.opened, []);
});
