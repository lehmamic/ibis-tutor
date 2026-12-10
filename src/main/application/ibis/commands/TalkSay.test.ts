// TalkSay.test.ts – An Ibis tool reaches only its own conversation, through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { ShowTaskCommand } from './ShowTask.ts';
import { TalkSayCommand } from './TalkSay.ts';

test('an Ibis tool reaches only the conversation of its own token and kid', async () => {
  const w = appMediator();
  w.actor.actor = 'ibis';
  assert.equal(
    await w.mediator.send(TalkSayCommand, { kidId: 'kim', token: 'tkim', args: { text: 'Hallo' } }),
    'said Hallo',
  );
  await assert.rejects(w.mediator.send(TalkSayCommand, { kidId: 'lea', token: 'tkim', args: { text: 'Hallo' } }), {
    message: 'This conversation has ended.',
  });
  await assert.rejects(
    w.mediator.send(ShowTaskCommand, { kidId: 'kim', token: 'pkim', args: { taskId: 't-1', wordId: 'w-1' } }),
    { message: 'Give either taskId or wordId.' },
  );
  assert.deepEqual(await w.mediator.send(ShowTaskCommand, { kidId: 'kim', token: 'pkim', args: { taskId: 't-1' } }), {
    shown: { taskId: 't-1' },
  });
});
