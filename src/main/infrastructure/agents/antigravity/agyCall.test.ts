import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { agyFixture } from '../../../../../test/fakes/fakeAgy.ts';
import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { startAgentCall } from '../shared/agentCallLog.ts';
import type { ToolUse } from '../shared/toolUse.ts';
import { ANTIGRAVITY } from './agyCall.ts';

const eventsOf = (name: string): Record<string, unknown>[] =>
  agyFixture(name)
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Record<string, unknown>);

function usesOf(events: Record<string, unknown>[]) {
  const uses: ToolUse[] = [];
  const reader = ANTIGRAVITY.toolUseReader({ folder: '/__KID__', store: '/__STORE__' }, (use) => uses.push(use));
  for (const event of events) reader.read(event);
  return { uses, counts: reader.counts() };
}

const unixOnly = { skip: path.sep !== '/' };

test('a loaded skill and its files are named, a file of the child is not', unixOnly, () => {
  const { uses, counts } = usesOf(eventsOf('skill'));
  assert.deepEqual(uses, [
    { type: 'skill', skill: 'probe-skill', ok: true },
    { type: 'file', place: 'kid', ok: true },
    { type: 'file', place: 'skills', file: 'probe-skill/references/word.md', ok: true },
  ]);
  assert.deepEqual(counts, { toolCalls: 4, toolErrors: 0 });
});

test('a refused read is a tool error outside the folders', unixOnly, () => {
  const { uses, counts } = usesOf(eventsOf('refused-read'));
  assert.deepEqual(uses, [{ type: 'file', place: 'other', ok: false }]);
  assert.deepEqual(counts, { toolCalls: 1, toolErrors: 1 });
});

test('a step whose end arrives before its start counts once', unixOnly, () => {
  const { uses, counts } = usesOf(eventsOf('refused-read').reverse());
  assert.equal(uses.length, 1);
  assert.deepEqual(counts, { toolCalls: 1, toolErrors: 1 });
});

test('agy counts the tokens of the whole conversation: a turn logs its own, the end the total', () => {
  const logger = new MemoryLogger();
  const call = startAgentCall(ANTIGRAVITY, { kind: 'talk', folder: '/kid' }, logger);
  for (const name of ['turn1', 'turn2']) {
    for (const event of eventsOf(name)) call.event(event);
    call.turn(true, 10);
  }
  call.end({ outcome: 'ok' });
  assert.deepEqual(
    logger.at('debug').map(({ fields: f }) => [f!.inputTokens, f!.cacheReadTokens, f!.outputTokens, f!.turns]),
    [
      [3542, 0, 34, 1],
      [2314, 1340, 25, 1],
    ],
  );
  const end = logger.at('info').at(-1)!.fields!;
  assert.deepEqual([end.inputTokens, end.cacheReadTokens, end.outputTokens, end.turns], [5856, 1340, 59, 2]);
  assert.equal(end.resolvedModel, 'gemini-4-hydrogen-low');
});
