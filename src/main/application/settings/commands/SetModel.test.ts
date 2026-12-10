// SetModel.test.ts – The model name and the first day of the week, with the messages the window shows.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { SetModelCommand } from './SetModel.ts';
import { SetWeekStartCommand } from './SetWeekStart.ts';

test('settings check the model name and the week day with the messages the window always showed', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetModelCommand, { model: 'rm -rf /' }), {
    message: 'Diesen Modellnamen kennt Claude Code nicht.',
  });
  await assert.rejects(w.mediator.send(SetWeekStartCommand, { day: 7 }), {
    message: 'Diesen Wochentag kennt Ibis nicht.',
  });
  const view = await w.mediator.send(SetWeekStartCommand, { day: 0 });
  assert.equal(view.version, '1.0.0');
  assert.equal(w.state.saved.weekStart, 0);
});
