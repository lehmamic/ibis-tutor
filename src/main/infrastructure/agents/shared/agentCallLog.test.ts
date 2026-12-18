import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { toLogLine, toLogRecord } from '../../logging/logEntry.ts';
import { LogRedactor } from '../../logging/LogRedactor.ts';
import { ANTIGRAVITY } from '../antigravity/agyCall.ts';
import { CODEX } from '../codex/codexCall.ts';
import { type AgentCallOutcome, REASON_CHARS, startAgentCall } from './agentCallLog.ts';

function ended(outcome: AgentCallOutcome, reason: string, agent = CODEX) {
  const logger = new MemoryLogger();
  startAgentCall(agent, { kind: 'test', folder: '/kid' }, logger).end({ outcome, reason });
  return logger.entries.at(-1)!;
}

test('a failed call is a warning with its reason, in the area of its agent', () => {
  for (const agent of [CODEX, ANTIGRAVITY]) {
    const { level, area, fields } = ended('failed', 'The model is not supported', agent);
    assert.deepEqual([level, area, fields!.reason], ['warn', agent.agent, 'The model is not supported']);
  }
});

test('a reason has no address, no account and no terminal colours, and is cut', () => {
  const { fields } = ended('failed', '\x1b[31msee https://example.org/auth?code=4711 as kim@example.org\x1b[0m\n');
  assert.equal(fields!.reason, 'see <url> as <email>');
  assert.equal(String(ended('failed', 'x'.repeat(1000)).fields!.reason).length, REASON_CHARS);
});

test('a token in a reason does not reach the log file', () => {
  const { level, area, event, fields } = ended('failed', 'refused: Bearer made-up.token and sk-ant-made-up-key');
  const redactor = new LogRedactor({ home: '/Users/anna' }, 'test-key');
  const line = toLogLine(toLogRecord({ time: new Date(), level, area, event, fields }, redactor));
  assert.match(line, /refused: \[secret\]/);
  assert.doesNotMatch(line, /made-up/);
});

test('a call that worked or was cancelled has no reason, and neither has an empty one', () => {
  for (const [outcome, reason] of [
    ['ok', 'x'],
    ['cancelled', 'x'],
    ['failed', ' '],
  ] as const)
    assert.ok(!('reason' in ended(outcome, reason).fields!), outcome);
});

test('a failed turn is a warning with its reason', () => {
  const logger = new MemoryLogger();
  startAgentCall(CODEX, { kind: 'talk', folder: '/kid' }, logger).turn(false, 10, 'The model is not supported');
  const { level, event, fields } = logger.entries.at(-1)!;
  assert.deepEqual([level, event, fields!.reason], ['warn', 'turn.finished', 'The model is not supported']);
});
