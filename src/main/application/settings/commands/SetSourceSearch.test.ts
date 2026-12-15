import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetSourceSearchCommand } from './SetSourceSearch.ts';

test('the web search is on until the parents turn it off', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetSourceSearchCommand, { on: false });
  assert.equal(w.state.saved.sourceSearch, false);
  assert.equal(view.sourceSearch, false);
});

test('only the parents change it, and only with a yes or no', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(SetSourceSearchCommand, { on: false }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetSourceSearchCommand, { on: 'no' as unknown as boolean }));
  assert.deepEqual(w.state.saved, {});
});
