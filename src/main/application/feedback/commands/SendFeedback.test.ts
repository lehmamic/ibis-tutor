import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ALL_CHOSEN, BUG, feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { ISSUE_PAGE, SCREENSHOT_IN_CLIPBOARD } from '../../../domain/feedback/issueUrl.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { CAPTURE_GONE } from '../sources.ts';
import { SendFeedbackCommand, SENT_KEPT } from './SendFeedback.ts';

const choices = { ...ALL_CHOSEN, details: [...ALL_CHOSEN.details] };

test('the kid cannot send feedback to GitHub', async () => {
  const w = feedbackWorld();
  await w.prepare();
  await assert.rejects(w.mediator.send(SendFeedbackCommand, { captureId: 'fb-1', text: BUG, choices }), {
    message: PARENTS_NEEDED,
  });
  assert.deepEqual(w.desk.opened, []);
});

test('sending opens the prefilled GitHub issue, saves the files and puts the screenshot on the clipboard', async () => {
  const w = feedbackWorld();
  w.actor.parentsOpen = true;
  await w.prepare();
  const sent = await w.mediator.send(SendFeedbackCommand, { captureId: 'fb-1', text: BUG, choices });
  assert.deepEqual(sent, { feedbackId: 'fb-1', clipboard: 'image', overflow: 'none', screenshot: true });
  assert.equal(w.desk.opened.length, 1);
  const url = new URL(w.desk.opened[0]);
  assert.equal(url.origin + url.pathname, ISSUE_PAGE);
  assert.equal(url.searchParams.get('template'), 'feedback-bug.yml');
  assert.match(url.searchParams.get('details')!, /Agent: Claude Code 2\.1\.0/);
  assert.match(url.searchParams.get('log')!, /slow/);
  assert.equal(url.searchParams.get('screenshot'), SCREENSHOT_IN_CLIPBOARD);
  assert.equal(w.desk.clipboard.image?.toString(), 'png');
  const stored = w.store.entries.get('fb-1')!;
  assert.equal(stored.record.status, 'sent');
  assert.equal(stored.record.sentAt, '2026-12-10T08:00:00.000Z');
  assert.equal(stored.attachments.log, '2026-12-10T08:00:00.000Z WARN [startup] slow');
});

test('deselected attachments and details stay out of the issue and the files', async () => {
  const w = feedbackWorld();
  w.actor.parentsOpen = true;
  await w.prepare();
  const sent = await w.mediator.send(SendFeedbackCommand, {
    captureId: 'fb-1',
    text: BUG,
    choices: { screenshot: false, log: false, details: ['app'] },
  });
  assert.equal(sent.clipboard, 'none');
  const url = new URL(w.desk.opened[0]);
  assert.equal(url.searchParams.get('log'), null);
  assert.equal(url.searchParams.get('screenshot'), null);
  assert.equal(url.searchParams.get('details'), '- App version: 1.0.0-alpha.5');
  assert.deepEqual(w.store.entries.get('fb-1')!.attachments, { screenshot: null, log: '' });
});

test('a text too long for the url goes to the clipboard instead of the screenshot', async () => {
  const w = feedbackWorld();
  w.actor.parentsOpen = true;
  await w.prepare();
  const sent = await w.mediator.send(SendFeedbackCommand, {
    captureId: 'fb-1',
    text: { ...BUG, description: 'z'.repeat(9000) },
    choices,
  });
  assert.equal(sent.overflow, 'textTooLong');
  assert.equal(sent.clipboard, 'text');
  assert.match(w.desk.clipboard.text!, /z{9000}/);
});

test('a capture is sent once; an old form must be opened again', async () => {
  const w = feedbackWorld();
  w.actor.parentsOpen = true;
  await w.prepare();
  await w.mediator.send(SendFeedbackCommand, { captureId: 'fb-1', text: BUG, choices });
  await assert.rejects(w.mediator.send(SendFeedbackCommand, { captureId: 'fb-1', text: BUG, choices }), {
    message: CAPTURE_GONE,
  });
});

test('the parents send a draft of the kid, and only the newest sent feedback is kept', async () => {
  const w = feedbackWorld();
  w.actor.parentsOpen = true;
  for (let i = 1; i <= SENT_KEPT + 1; i++) {
    await w.prepare();
    await w.mediator.send(SendFeedbackCommand, { captureId: `fb-${i}`, text: BUG, choices });
  }
  assert.equal(w.store.entries.size, SENT_KEPT);
  await w.prepare();
  w.store.entries.set('fb-draft', {
    record: {
      ...w.store.entries.get('fb-2')!.record,
      id: 'fb-draft',
      status: 'draft',
      createdAt: '2026-12-01T08:00:00.000Z',
      sentAt: undefined,
    },
    attachments: { screenshot: null, log: 'draft log' },
  });
  w.setNow('2026-12-11T08:00:00.000Z');
  const sent = await w.mediator.send(SendFeedbackCommand, { feedbackId: 'fb-draft', text: BUG, choices });
  assert.equal(sent.feedbackId, 'fb-draft');
  assert.equal(w.store.entries.get('fb-draft')!.record.status, 'sent');
  assert.equal(w.store.entries.size, SENT_KEPT);
  assert.match(new URL(w.desk.opened.at(-1)!).searchParams.get('log')!, /draft log/);
  assert.deepEqual(w.news, ['feedback']);
});

test('when the browser cannot open the issue, the draft stays a draft and the parents get no news', async () => {
  const w = feedbackWorld();
  w.actor.parentsOpen = true;
  await w.prepare();
  w.store.entries.set('fb-draft', {
    record: {
      id: 'fb-draft',
      status: 'draft',
      createdAt: '2026-12-09T08:00:00.000Z',
      text: BUG,
      choices,
      details: [],
    },
    attachments: { screenshot: null, log: '' },
  });
  w.desk.failOpen = true;
  await assert.rejects(w.mediator.send(SendFeedbackCommand, { feedbackId: 'fb-draft', text: BUG, choices }));
  assert.equal(w.store.entries.get('fb-draft')!.record.status, 'draft');
  assert.equal(w.store.entries.get('fb-draft')!.record.sentAt, undefined);
  assert.deepEqual(w.news, []);
});
