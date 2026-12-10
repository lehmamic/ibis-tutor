import assert from 'node:assert/strict';
import { test } from 'node:test';

import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { ClarifyWorksheetItemCommand } from './ClarifyWorksheetItem.ts';

const KID = 'kim';

test('an unknown or unchecked worksheet cannot be clarified', async () => {
  const { w, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: 'ws-none', n: 1, correct: true }),
    /Unknown or unchecked worksheet/,
  );
});

test('a worksheet id without the ws- prefix is rejected', async () => {
  const { w, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: 'abc', n: 1, correct: true }),
    /worksheet id looks like ws-/,
  );
});
