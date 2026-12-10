import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { CreateIbisWorksheetCommand } from './CreateIbisWorksheet.ts';

test('only a running talk may make a worksheet, and its input is checked by the command schema', async () => {
  const w = ibisWorld();
  const sheet = { subject: 'fr', title: 'Blatt', taskIds: ['t-1', 't-2', 't-3', 't-4'] };
  const practice = await w.start();
  await assert.rejects(w.tool(CreateIbisWorksheetCommand, sheet, practice), /This conversation has ended/);
  await assert.rejects(
    w.tool(
      CreateIbisWorksheetCommand,
      { ...sheet, variants: [{ baseTaskId: 't-1', question: ['?'], solutions: [] }] } as never,
      w.talk,
    ),
    /Invalid input/,
  );
  const made = await w.tool(CreateIbisWorksheetCommand, sheet, w.talk);
  assert.ok(made.id);
  assert.equal(w.worksheets.files.size, 1);
});
