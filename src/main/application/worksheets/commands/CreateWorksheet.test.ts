import assert from 'node:assert/strict';
import { test } from 'node:test';

import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';

const KID = 'kim';

test('the kid makes a sheet by the rule: it is saved, its PDF opens, and Ibis hears about it', async () => {
  const { ws, mediator, raised } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: 's-1' });
  assert.equal(sheet.stepId, 's-1');
  assert.ok(ws.worksheets.files.has(sheet.id));
  assert.deepEqual(ws.opened, [sheet.id + '.pdf']);
  assert.deepEqual(raised(), ['WorksheetMade']);
});

test('the PDF is written and opened only after the sheet is saved', async () => {
  const { ws, mediator, w } = worksheetMediator();
  const seen: string[] = [];
  const commit = ws.files.commit.bind(ws.files);
  ws.files.commit = async (kidId: string) => {
    seen.push('pdf written');
    await commit(kidId);
  };
  ws.worksheetDeps.opener.open = () => {
    seen.push('opened');
  };
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: 's-1' });
  assert.deepEqual([seen, ws.files.pdfs], [['pdf written', 'opened'], [sheet.id]]);
  w.jobs.commit = async () => {
    throw new Error('disk full');
  };
  seen.length = 0;
  await assert.rejects(mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: 's-1' }), /disk full/);
  assert.deepEqual([seen, ws.files.pdfs], [[], [sheet.id]], 'a failed save writes no PDF and opens nothing');
});
