import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { DiscardFeedbackCommand } from './DiscardFeedback.ts';
import { SubmitFeedbackCommand } from './SubmitFeedback.ts';

test('only the parents discard a draft of the kid', async () => {
  const w = feedbackWorld();
  await w.prepare();
  const choices = { screenshot: false, log: false, details: [] };
  await w.mediator.send(SubmitFeedbackCommand, { captureId: 'fb-1', text: BUG, choices });
  await assert.rejects(w.mediator.send(DiscardFeedbackCommand, { feedbackId: 'fb-1' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await w.mediator.send(DiscardFeedbackCommand, { feedbackId: 'fb-1' });
  assert.equal(w.store.entries.size, 0);
  assert.deepEqual(w.news, ['feedback', 'feedback']);
});
