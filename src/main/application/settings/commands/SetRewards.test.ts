import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetRewardsCommand } from './SetRewards.ts';

test('an adult hides stars, levels and badges, and shows them again', async () => {
  const w = appMediator();
  w.mode.adults = true;
  w.actor.parentsOpen = true;
  const hidden = await w.mediator.send(SetRewardsCommand, { on: false });
  assert.equal(w.state.saved.rewards, false);
  assert.equal(hidden.rewards, false);
  const shown = await w.mediator.send(SetRewardsCommand, { on: true });
  assert.equal(shown.rewards, true);
});

test('a child always sees the rewards, whatever is saved', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetRewardsCommand, { on: false });
  assert.equal(w.state.saved.rewards, false);
  assert.equal(view.rewards, true);
});

test('only the parents change it, and only with a yes or no', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(SetRewardsCommand, { on: false }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetRewardsCommand, { on: 'no' as unknown as boolean }));
  assert.deepEqual(w.state.saved, {});
});
