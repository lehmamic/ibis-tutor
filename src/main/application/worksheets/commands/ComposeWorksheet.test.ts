// ComposeWorksheet.test.ts – A sheet Ibis puts together, through the real behaviors against in-memory stand-ins.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { ComposeWorksheetCommand } from './ComposeWorksheet.ts';

const KID = 'kim';

test('a sheet Ibis puts together is saved without news for Ibis; a wrong task is an error for Ibis and saves nothing', async () => {
  const { w, ws, mediator, raised } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ComposeWorksheetCommand, {
      kidId: KID,
      sheet: { subject: 'fr', taskIds: ['t-1', 't-2', 't-3', 'nope'] },
    }),
    /Unknown task: nope/,
  );
  assert.equal(ws.worksheets.files.size, 0);
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: { stepId: 's-1', taskIds: ['t-1', 't-2', 't-3', 't-4'] },
  });
  assert.deepEqual([made.tasks, made.opened], [4, true]);
  assert.equal(ws.worksheets.files.get(made.id)?.title, 'Blatt');
  assert.deepEqual(raised(), []);
  assert.deepEqual(ws.news, ['plan']);
});
