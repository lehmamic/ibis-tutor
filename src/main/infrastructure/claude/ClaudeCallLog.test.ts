import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import { startCall, STDERR_TAIL_CHARS } from './ClaudeCallLog.ts';

test('a call writes a start and an end entry with kind, model, duration, exit code and outcome', () => {
  const logger = new MemoryLogger();
  const call = startCall('avatar', 'sonnet', logger);
  call.end({ outcome: 'ok', exitCode: 0 });
  assert.deepEqual(
    logger.entries.map((e) => [e.level, e.area, e.event]),
    [
      ['info', 'claude', 'call.started'],
      ['info', 'claude', 'call.finished'],
    ],
  );
  const end = logger.entries[1].fields!;
  assert.equal(end.kind, 'avatar');
  assert.equal(end.model, 'sonnet');
  assert.equal(end.exitCode, 0);
  assert.equal(end.outcome, 'ok');
  assert.equal(end.correlationId, call.correlationId);
  assert.equal(typeof end.durationMs, 'number');
});

test('without a model the entry says default', () => {
  const logger = new MemoryLogger();
  startCall('test', undefined, logger);
  assert.equal(logger.entries[0].fields!.model, 'default');
});

test('a failure is a warning with the end of stderr, cut and without terminal colours', () => {
  const logger = new MemoryLogger();
  const call = startCall('material', undefined, logger);
  call.end({ outcome: 'timeout', exitCode: null, stderr: 'x'.repeat(1000) + '\x1b[31mboom\x1b[0m\n' });
  const end = logger.at('warn')[0];
  assert.equal(end.fields!.outcome, 'timeout');
  assert.equal(end.fields!.exitCode, null);
  const tail = end.fields!.stderrTail as string;
  assert.equal(tail.length, STDERR_TAIL_CHARS);
  assert.ok(tail.endsWith('boom'));
});

test('a cancel is calm, and a second end is ignored', () => {
  const logger = new MemoryLogger();
  const call = startCall('avatar', undefined, logger);
  call.end({ outcome: 'cancelled' });
  call.end({ outcome: 'failed' });
  assert.equal(logger.at('info').length, 2);
  assert.equal(logger.at('warn').length, 0);
});

test('a turn is a debug entry', () => {
  const logger = new MemoryLogger();
  startCall('talk', undefined, logger).turn(true, 1200);
  assert.deepEqual(logger.at('debug')[0].fields, {
    correlationId: logger.entries[0].fields!.correlationId,
    kind: 'talk',
    model: 'default',
    ok: true,
    durationMs: 1200,
  });
});
