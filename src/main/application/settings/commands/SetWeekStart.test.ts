import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetWeekStartCommand } from './SetWeekStart.ts';

test('the week start is saved', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await w.mediator.send(SetWeekStartCommand, { day: 6 });
  assert.equal(w.state.saved.weekStart, 6);
});

test('only the parents change it, and a day outside 0 to 6 or a fraction is refused', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(SetWeekStartCommand, { day: 1 }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  for (const day of [-1, 1.5, '1'])
    await assert.rejects(w.mediator.send(SetWeekStartCommand, { day }), {
      message: 'Diesen Wochentag kennt Ibis nicht.',
    });
  assert.deepEqual(w.state.saved, {});
});
