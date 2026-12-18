import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { startCall, STDERR_TAIL_CHARS } from './ClaudeCallLog.ts';

test('a call writes a start and an end entry with kind, model, duration, exit code and outcome', () => {
  const logger = new MemoryLogger();
  const call = startCall({ kind: 'avatar', folder: '/kid', model: 'sonnet', effort: 'low' }, logger);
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
  assert.equal(end.agent, 'claude');
  assert.equal(end.model, 'sonnet');
  assert.equal(end.effort, 'low');
  assert.equal(end.exitCode, 0);
  assert.equal(end.outcome, 'ok');
  assert.equal(end.correlationId, call.correlationId);
  assert.equal(typeof end.durationMs, 'number');
});

test('without a model or effort the entry says default', () => {
  const logger = new MemoryLogger();
  startCall({ kind: 'test', folder: '/kid' }, logger);
  assert.equal(logger.entries[0].fields!.model, 'default');
  assert.equal(logger.entries[0].fields!.effort, 'default');
});

test('a failure is a warning with the end of stderr, cut and without terminal colours', () => {
  const logger = new MemoryLogger();
  const call = startCall({ kind: 'material', folder: '/kid' }, logger);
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
  const call = startCall({ kind: 'avatar', folder: '/kid' }, logger);
  call.end({ outcome: 'cancelled' });
  call.end({ outcome: 'failed' });
  assert.equal(logger.at('info').length, 2);
  assert.equal(logger.at('warn').length, 0);
});

test('a turn is a debug entry', () => {
  const logger = new MemoryLogger();
  startCall({ kind: 'talk', folder: '/kid' }, logger).turn(true, 1200);
  assert.deepEqual(logger.at('debug')[0].fields, {
    correlationId: logger.entries[0].fields!.correlationId,
    kind: 'talk',
    agent: 'claude',
    model: 'default',
    effort: 'default',
    ok: true,
    durationMs: 1200,
  });
});

test('the model Claude Code chose is logged at the end, also after a timeout, and nothing else of the event', () => {
  const logger = new MemoryLogger();
  const call = startCall({ kind: 'avatar', folder: '/kid', model: 'sonnet' }, logger);
  call.event({ type: 'system', subtype: 'init', model: 'claude-sonnet-4-6', cwd: '/kid/secret' });
  call.event({ type: 'assistant', model: 'other' });
  call.end({ outcome: 'timeout' });
  const end = logger.at('warn')[0].fields!;
  assert.equal(end.model, 'sonnet');
  assert.equal(end.resolvedModel, 'claude-sonnet-4-6');
  assert.ok(!JSON.stringify(logger.entries).includes('secret'));
});

test('without a readable model in an init event the entry has no resolvedModel', () => {
  for (const event of [
    { type: 'assistant', model: 'other' },
    { type: 'system', subtype: 'status', model: 'other' },
    { type: 'system', subtype: 'init' },
    { type: 'system', subtype: 'init', model: 7 },
  ]) {
    const logger = new MemoryLogger();
    const call = startCall({ kind: 'avatar', folder: '/kid', model: 'sonnet' }, logger);
    call.event(event);
    call.end({ outcome: 'ok' });
    assert.ok(!('resolvedModel' in logger.entries[1].fields!), JSON.stringify(event));
  }
});

const APP_TOOLS = { url: 'http://127.0.0.1:1/mcp', token: 'secret-token', callId: 'episode-1' };
const result = (tokens: number, more: object = {}) => ({
  type: 'result',
  is_error: false,
  num_turns: 2,
  usage: {
    input_tokens: tokens,
    cache_read_input_tokens: 10,
    cache_creation_input_tokens: 20,
    output_tokens: 5,
  },
  ...more,
});

test('start and end say what the call is for and what it may do, with the id of its tool calls', () => {
  const logger = new MemoryLogger();
  const access = { readFiles: true, skills: true, skillScripts: true, appTools: APP_TOOLS };
  const call = startCall({ kind: 'material', folder: '/kid', access, jobId: 'job-1' }, logger);
  call.end({ outcome: 'ok' });
  for (const { fields } of logger.entries) {
    assert.equal(fields!.correlationId, 'episode-1');
    assert.equal(fields!.jobId, 'job-1');
    assert.deepEqual(
      [fields!.readFiles, fields!.skills, fields!.scripts, fields!.web, fields!.appTools],
      [true, true, true, false, true],
    );
  }
  assert.ok(!JSON.stringify(logger.entries).includes('secret-token'));
});

test('a conversation names the kid, and scripts without the app tools are no access', () => {
  const logger = new MemoryLogger();
  startCall({ kind: 'talk', folder: '/kid', kidId: 'kim', access: { skills: true, skillScripts: true } }, logger);
  const { kid, jobId, scripts, correlationId } = logger.entries[0].fields!;
  assert.deepEqual([kid, jobId, scripts], ['kim', undefined, false]);
  assert.match(String(correlationId), /^claude-/);
});

test('the end sums the tokens of all turns and counts the tools, a turn has its own tokens', () => {
  const logger = new MemoryLogger();
  const call = startCall({ kind: 'talk', folder: '/kid' }, logger);
  for (const tokens of [100, 50]) {
    call.event(result(tokens));
    call.turn(true, 10, result(tokens));
  }
  call.end({ outcome: 'ok' });
  assert.deepEqual(
    logger.at('debug').map((e) => e.fields!.inputTokens),
    [100, 50],
  );
  const end = logger.at('info')[1].fields!;
  assert.deepEqual(
    [end.inputTokens, end.cacheReadTokens, end.cacheWriteTokens, end.outputTokens, end.turns],
    [150, 20, 40, 10, 4],
  );
  assert.deepEqual([end.toolCalls, end.toolErrors], [0, 0]);
});

test('what was sent and answered is text at debug only', () => {
  const logger = new MemoryLogger();
  const call = startCall({ kind: 'talk', folder: '/kid' }, logger);
  call.sent('prompt', 'MARKER sent');
  call.answered('MARKER answer');
  call.event({ type: 'assistant', message: { content: [{ type: 'text', text: 'MARKER event' }] } });
  call.end({ outcome: 'ok' });
  assert.deepEqual(
    logger.at('debug').map((e) => [e.event, e.fields!.part, e.fields!.length, e.fields!.content]),
    [
      ['call.sent', 'prompt', 11, 'MARKER sent'],
      ['call.answered', undefined, 13, 'MARKER answer'],
    ],
  );
  assert.ok(!JSON.stringify(logger.at('info')).includes('MARKER'));
});
