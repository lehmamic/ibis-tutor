import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import { StartupTimeline } from './StartupTimeline.ts';

test('a startup mark goes into the log of the area startup with the time since the process started', () => {
  const logger = new MemoryLogger();
  let now = 120.4;
  const timeline = new StartupTimeline(logger, () => now);
  timeline.mark('whenReady');
  now = 480.6;
  timeline.mark('startup.step', { step: 'plugin', durationMs: 12 });
  assert.deepEqual(
    logger.entries.map((e) => [e.level, e.area, e.event, e.fields]),
    [
      ['info', 'startup', 'whenReady', { msSinceStart: 120 }],
      ['info', 'startup', 'startup.step', { step: 'plugin', durationMs: 12, msSinceStart: 481 }],
    ],
  );
  assert.deepEqual(timeline.marks(), [
    { event: 'whenReady', msSinceStart: 120 },
    { event: 'startup.step', msSinceStart: 481 },
  ]);
});

test('reached waits for a mark and answers at once when the mark is already there', async () => {
  const timeline = new StartupTimeline(new MemoryLogger(), () => 1);
  const order: string[] = [];
  const later = timeline.reached('renderer.dataLoaded').then(() => order.push('dataLoaded'));
  timeline.mark('window.rendered');
  await Promise.resolve();
  assert.deepEqual(order, []);
  timeline.mark('renderer.dataLoaded');
  await later;
  await timeline.reached('window.rendered');
  assert.deepEqual(order, ['dataLoaded']);
});
