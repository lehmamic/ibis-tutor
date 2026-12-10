import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackWorld } from '../../../../../test/fakes/feedback.ts';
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
    { key: 'claude', value: '2.1.0' },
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
    ['feedback.screenshot.failed', 'feedback.claudeVersion.unknown'],
  );
});

test('a page name that is no plain route name is not passed on', async () => {
  const w = feedbackWorld();
  const preview = await w.mediator.send(PrepareFeedbackCommand, { page: 'subjects/Levin' });
  assert.equal(preview.details.find((d) => d.key === 'page')?.value, 'unknown');
});
