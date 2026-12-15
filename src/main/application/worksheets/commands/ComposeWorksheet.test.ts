import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { ComposeWorksheetCommand } from './ComposeWorksheet.ts';

const KID = 'kim';

test('a sheet Ibis puts together is saved without news for Ibis; a base outside the round is an error for Ibis and saves nothing', async () => {
  const { w, ws, mediator, raised } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ComposeWorksheetCommand, {
      kidId: KID,
      sheet: {
        subject: 'fr',
        variants: [{ baseTaskId: 'nope', question: ['Wort 9'], solutions: ['mot9'], hint: '', explain: '' }],
      },
    }),
    /nope is not in it. Call next_round/,
  );
  assert.equal(ws.worksheets.files.size, 0);
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: { stepId: 's-1', count: 4 },
  });
  assert.deepEqual([made.tasks, made.opened], [4, true]);
  assert.equal(ws.worksheets.files.get(made.id)?.title, 'Blatt');
  assert.deepEqual(raised(), []);
  assert.deepEqual(ws.news, ['plan']);
});

test('a sheet Ibis asks for without an area takes the practice test planned today, with its title and as a test', async () => {
  const { w, ws, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  const plan = w.goals.of(KID).plan;
  plan[0] = { ...plan[0], date: TODAY, kind: 'practiceTest', title: 'Probe' };
  const made = await mediator.send(ComposeWorksheetCommand, { kidId: KID, sheet: { subject: 'fr' } });
  const sheet = ws.worksheets.files.get(made.id)!;
  assert.deepEqual([sheet.stepId, sheet.title, sheet.test, made.test], ['s-1', 'Probe', true, true]);
});
