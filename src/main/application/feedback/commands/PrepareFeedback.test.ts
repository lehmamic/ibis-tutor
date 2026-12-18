import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackWorld } from '../../../../../test/fakes/feedback.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { PrepareFeedbackCommand } from './PrepareFeedback.ts';

test('the kid prepares feedback without a data folder: screenshot, log excerpt and technical details, nothing about the kid', async () => {
  const w = feedbackWorld();
  const preview = await w.prepare('practice');
  assert.deepEqual(preview.source, { captureId: 'fb-1' });
  assert.equal(preview.screenshot, 'data:image/png;base64,' + Buffer.from('png').toString('base64'));
  assert.match(preview.log, /slow/);
  assert.deepEqual(preview.details, [
    { key: 'app', value: '1.0.0-alpha.5' },
    { key: 'os', value: '15.2' },
    { key: 'claude', value: 'Claude Code 2.1.0' },
    { key: 'page', value: 'practice' },
    { key: 'channel', value: 'prerelease' },
  ]);
});

test('a failed screenshot or an unknown Claude Code gives a form anyway', async () => {
  const w = feedbackWorld();
  w.desk.failCapture = true;
  w.unplugClaude();
  const preview = await w.prepare();
  assert.equal(preview.screenshot, null);
  assert.equal(preview.details.find((d) => d.key === 'claude')?.value, 'unknown');
  assert.deepEqual(
    w.logger.at('warn').map((e) => e.event),
    ['feedback.screenshot.failed', 'feedback.agentVersion.unknown'],
  );
});

test('a page name that is no plain route name is not passed on', async () => {
  const w = feedbackWorld();
  const preview = await w.mediator.send(PrepareFeedbackCommand, { page: 'subjects/Levin' });
  assert.equal(preview.details.find((d) => d.key === 'page')?.value, 'unknown');
});

test('from the log viewer the excerpt holds the chosen entries, and only the parents may choose them', async () => {
  const w = feedbackWorld();
  const logKeys = ['2026-12-10T08:00:00.000Z#0', '2026-12-10T08:00:01.000Z#0'];
  await assert.rejects(w.mediator.send(PrepareFeedbackCommand, { page: 'log', logKeys }), {
    message: PARENTS_NEEDED,
  });
  w.actor.parentsOpen = true;
  const preview = await w.mediator.send(PrepareFeedbackCommand, { page: 'log', logKeys });
  assert.equal(preview.log, 'chosen 2026-12-10T08:00:00.000Z#0\nchosen 2026-12-10T08:00:01.000Z#0');
  assert.equal(preview.details.find((d) => d.key === 'page')?.value, 'log');
  await assert.rejects(w.mediator.send(PrepareFeedbackCommand, { page: 'log', logKeys: ['../etc#1'] }));
});
