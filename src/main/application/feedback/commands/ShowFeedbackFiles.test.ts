import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ALL_CHOSEN, BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { FEEDBACK_GONE } from '../sources.ts';
import { SendFeedbackCommand } from './SendFeedback.ts';
import { ShowFeedbackFilesCommand } from './ShowFeedbackFiles.ts';

test('the parents show the files of a sent feedback in the Finder', async () => {
  const w = feedbackWorld();
  await w.prepare();
  await assert.rejects(w.mediator.send(ShowFeedbackFilesCommand, { feedbackId: 'fb-1' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(ShowFeedbackFilesCommand, { feedbackId: 'fb-1' }), { message: FEEDBACK_GONE });
  const choices = { ...ALL_CHOSEN, details: [...ALL_CHOSEN.details] };
  await w.mediator.send(SendFeedbackCommand, { captureId: 'fb-1', text: BUG, choices });
  await w.mediator.send(ShowFeedbackFilesCommand, { feedbackId: 'fb-1' });
  assert.deepEqual(w.desk.folders, ['/feedback/fb-1']);
});
