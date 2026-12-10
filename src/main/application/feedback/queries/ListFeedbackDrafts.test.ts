import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ALL_CHOSEN, BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SendFeedbackCommand } from '../commands/SendFeedback.ts';
import { SubmitFeedbackCommand } from '../commands/SubmitFeedback.ts';
import { ListFeedbackDraftsQuery } from './ListFeedbackDrafts.ts';

test('the parents see the drafts of the kids, not the sent feedback', async () => {
  const w = feedbackWorld();
  const choices = { ...ALL_CHOSEN, details: [...ALL_CHOSEN.details] };
  await w.prepare();
  await w.mediator.send(SubmitFeedbackCommand, { captureId: 'fb-1', text: BUG, choices });
  await assert.rejects(w.mediator.send(ListFeedbackDraftsQuery, {}), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await w.prepare();
  await w.mediator.send(SendFeedbackCommand, { captureId: 'fb-2', text: BUG, choices });
  assert.deepEqual(await w.mediator.send(ListFeedbackDraftsQuery, {}), [
    { id: 'fb-1', kind: 'bug', title: 'Knopf fehlt', createdAt: '2026-12-10T08:00:00.000Z' },
  ]);
});
