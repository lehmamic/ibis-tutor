import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { CopyFeedbackCommand, NO_SCREENSHOT } from './CopyFeedback.ts';
import { SendFeedbackCommand } from './SendFeedback.ts';

test('the parents copy the whole text or the screenshot of a sent feedback again', async () => {
  const w = feedbackWorld();
  await w.prepare();
  w.actor.parentsOpen = true;
  await w.mediator.send(SendFeedbackCommand, {
    captureId: 'fb-1',
    text: BUG,
    choices: { screenshot: true, log: true, details: ['app'] },
  });
  await w.mediator.send(CopyFeedbackCommand, { feedbackId: 'fb-1', what: 'text' });
  assert.match(w.desk.clipboard.text!, /^# Knopf fehlt\n\n### Description\n\nNach der Aufgabe/);
  assert.match(w.desk.clipboard.text!, /- App version: 1\.0\.0-alpha\.5\n\n### Log excerpt/);
  assert.doesNotMatch(w.desk.clipboard.text!, /macOS/);
  await w.mediator.send(CopyFeedbackCommand, { feedbackId: 'fb-1', what: 'image' });
  assert.equal(w.desk.clipboard.image?.toString(), 'png');
  w.actor.parentsOpen = false;
  await assert.rejects(w.mediator.send(CopyFeedbackCommand, { feedbackId: 'fb-1', what: 'text' }), {
    message: PARENTS_NEEDED,
  });
});

test('copying a screenshot that was not chosen says so', async () => {
  const w = feedbackWorld();
  await w.prepare();
  w.actor.parentsOpen = true;
  await w.mediator.send(SendFeedbackCommand, {
    captureId: 'fb-1',
    text: BUG,
    choices: { screenshot: false, log: false, details: [] },
  });
  await assert.rejects(w.mediator.send(CopyFeedbackCommand, { feedbackId: 'fb-1', what: 'image' }), {
    message: NO_SCREENSHOT,
  });
});
