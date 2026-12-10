import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SubmitFeedbackCommand } from '../commands/SubmitFeedback.ts';
import { FEEDBACK_GONE } from '../sources.ts';
import { GetFeedbackDraftQuery } from './GetFeedbackDraft.ts';

test('the parents open a draft of the kid with its text, choices and attachments', async () => {
  const w = feedbackWorld();
  await w.prepare('plan');
  const choices = { screenshot: true, log: true, details: ['page' as const] };
  await w.mediator.send(SubmitFeedbackCommand, { captureId: 'fb-1', text: BUG, choices });
  await assert.rejects(w.mediator.send(GetFeedbackDraftQuery, { feedbackId: 'fb-1' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  const draft = await w.mediator.send(GetFeedbackDraftQuery, { feedbackId: 'fb-1' });
  assert.deepEqual(draft.source, { feedbackId: 'fb-1' });
  assert.deepEqual(draft.text, BUG);
  assert.deepEqual(draft.choices, choices);
  assert.match(draft.screenshot!, /^data:image\/png;base64,/);
  assert.match(draft.log, /slow/);
  assert.equal(draft.details.length, 5);
  await assert.rejects(w.mediator.send(GetFeedbackDraftQuery, { feedbackId: 'fb-9' }), { message: FEEDBACK_GONE });
});
