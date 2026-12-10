import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loggingWorld } from '../../../../../test/fakes/logging.ts';
import { MAX_REPORTS_PER_MINUTE, ReportRendererErrorCommand } from './ReportRendererError.ts';

test('a renderer error goes into the log as an error of the area renderer, also from the kid and without a folder', async () => {
  const w = loggingWorld();
  await w.mediator.send(ReportRendererErrorCommand, {
    kind: 'unhandledrejection',
    name: 'TypeError',
    message: 'x is undefined',
    stack: '    at App (app.js:1:1)',
  });
  assert.equal(w.logger.entries.length, 1);
  const [entry] = w.logger.entries;
  assert.equal(entry.level, 'error');
  assert.equal(entry.area, 'renderer');
  assert.equal(entry.event, 'renderer.unhandledrejection');
  assert.deepEqual(entry.error, { name: 'TypeError', message: 'x is undefined', stack: 'at App (app.js:1:1)' });
});

test('a renderer report is clipped and an unknown kind counts as error', async () => {
  const w = loggingWorld();
  await w.mediator.send(ReportRendererErrorCommand, {
    kind: 'whatever' as never,
    message: 'm'.repeat(2000),
    stack: 's'.repeat(9000),
  });
  const error = w.logger.entries[0].error as { name: string; message: string; stack: string };
  assert.equal(w.logger.entries[0].event, 'renderer.error');
  assert.equal(error.name, 'Error');
  assert.equal(error.message.length, 500);
  assert.equal(error.stack.length, 4000);
});

test('a flood of renderer reports is cut per minute and the dropped ones are counted', async () => {
  const w = loggingWorld();
  for (let i = 0; i < MAX_REPORTS_PER_MINUTE + 5; i++)
    await w.mediator.send(ReportRendererErrorCommand, { kind: 'render', message: 'loop' });
  assert.equal(w.logger.at('error').length, MAX_REPORTS_PER_MINUTE);
  w.later(60_000);
  await w.mediator.send(ReportRendererErrorCommand, { kind: 'render', message: 'again' });
  assert.deepEqual(w.logger.at('warn')[0].fields, { count: 5 });
  assert.equal(w.logger.at('error').length, MAX_REPORTS_PER_MINUTE + 1);
});
