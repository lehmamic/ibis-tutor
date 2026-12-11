import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { SubmitFeedbackCommand } from './SubmitFeedback.ts';

test('the kid hands feedback to the parents: saved as a draft with the chosen attachments, nothing opened', async () => {
  const w = feedbackWorld();
  await w.prepare();
  const answer = await w.mediator.send(SubmitFeedbackCommand, {
    captureId: 'fb-1',
    text: BUG,
    choices: { screenshot: true, log: false, details: ['app', 'page'] },
  });
  assert.deepEqual(answer, { feedbackId: 'fb-1' });
  const stored = w.store.entries.get('fb-1')!;
  assert.equal(stored.record.status, 'draft');
  assert.deepEqual(stored.record.choices, { screenshot: true, log: false, details: ['app', 'page'] });
  assert.equal(stored.attachments.log, '');
  assert.equal(stored.attachments.screenshot?.toString(), 'png');
  assert.deepEqual(w.desk.opened, []);
  assert.deepEqual(w.news, ['feedback']);
});

test('a feedback without a title is refused', async () => {
  const w = feedbackWorld();
  await w.prepare();
  await assert.rejects(
    w.mediator.send(SubmitFeedbackCommand, {
      captureId: 'fb-1',
      text: { ...BUG, title: '  ' },
      choices: { screenshot: false, log: false, details: [] },
    }),
  );
  assert.equal(w.store.entries.size, 0);
});
