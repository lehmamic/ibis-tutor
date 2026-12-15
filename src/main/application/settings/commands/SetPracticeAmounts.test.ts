import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetPracticeAmountsCommand } from './SetPracticeAmounts.ts';

test('the parents change the practice amounts, only the deviations are saved', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetPracticeAmountsCommand, { tasksPer10: 8, pagesPerSheet: 2 });
  assert.deepEqual(w.state.changes, [{ amounts: { tasksPer10: 8, pagesPerSheet: null } }], 'only the change is sent');
  assert.deepEqual(w.state.saved.amounts, { tasksPer10: 8 });
  assert.deepEqual(view.amounts.tasksPer10, { value: 8, suggested: 5, min: 1, max: 15, changed: true });
  assert.equal(view.amounts.pagesPerSheet.changed, false);
  assert.equal(view.amounts.wordsPer10.value, 10);
});

test('back to the suggestion removes the deviation and keeps the others', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await w.mediator.send(SetPracticeAmountsCommand, { tasksPer10: 8, wordsPer10: 20 });
  const view = await w.mediator.send(SetPracticeAmountsCommand, { tasksPer10: null });
  assert.deepEqual(w.state.changes.at(-1), { amounts: { tasksPer10: null } });
  assert.deepEqual(w.state.saved.amounts, { wordsPer10: 20 });
  assert.equal(view.amounts.tasksPer10.value, 5);
  assert.equal(view.amounts.tasksPer10.changed, false);
});

test('only the parents change them, and only within the bounds', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(SetPracticeAmountsCommand, { tasksPer10: 8 }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetPracticeAmountsCommand, { pagesPerSheet: 9 }));
  await assert.rejects(w.mediator.send(SetPracticeAmountsCommand, { wordsPer10: 2.5 }));
  assert.deepEqual(w.state.saved, {});
});
