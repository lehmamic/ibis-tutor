// CreateWorksheet.test.ts – A sheet the kid makes, through the real behaviors against in-memory stand-ins.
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
