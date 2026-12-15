import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { KID, representationWorld } from '../../../../../test/fakes/representationWorld.ts';
import { GetRevisionPromptQuery } from './GetRevisionPrompt.ts';

test('a revision job gets the template, the reported task and the photo; another job gets none', async () => {
  const w = representationWorld();
  w.library.approve('rt-1', 'Zahlenstrahl', NUMBER_LINE);
  w.addTask({
    id: 't-1',
    representation: { template: NUMBER_LINE, values: { to: 40 }, source: { id: 'rt-1', version: 1 } },
  });
  w.job('job-9', {
    kind: 'representation',
    status: 'running',
    revision: { taskId: 't-1', templateId: 'rt-1', version: 1, photo: '1~heft.jpg' },
  });
  w.job('job-2');
  w.actor.actor = 'app';
  const prompt = await w.mediator.send(GetRevisionPromptQuery, { kidId: KID, jobId: 'job-9' });
  assert.deepEqual(
    [prompt.name, prompt.question, prompt.photo, prompt.values, prompt.template],
    ['Zahlenstrahl', 'Wo ist 40?', '1~heft.jpg', { to: 40 }, NUMBER_LINE],
  );
  await assert.rejects(w.mediator.send(GetRevisionPromptQuery, { kidId: KID, jobId: 'job-2' }));
});
