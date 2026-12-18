import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agyFixture } from '../../../../../test/fakes/fakeAgy.ts';
import type { AgentEvent } from '../../../application/abstractions/IAgent.ts';
import { agyEventReader, type AgyResult } from './agyEvents.ts';

const STORE = '/__STORE__';

function read(lines: string) {
  const events: AgentEvent[] = [];
  const reads: string[] = [];
  const reader = agyEventReader({ store: STORE, onEvent: (e) => events.push(e), onRead: (file) => reads.push(file) });
  const results = lines
    .trim()
    .split('\n')
    .map((line): AgyResult | null => reader.take(JSON.parse(line) as Record<string, unknown>))
    .filter((result) => result !== null);
  return { events, reads, results, lastText: reader.lastText() };
}

const activities = (events: AgentEvent[]) => events.flatMap((e) => (e.type === 'activity' ? [e.activity] : []));
const step = (fields: object) => JSON.stringify({ event: 'step_update', step_update: fields });
const readStep = (state: string) =>
  step({
    step_index: 1,
    state,
    step_type: 'tool',
    tool_name: 'read_file',
    tool_info: { parameters: { Path: '/kid/a.png' } },
  });

test('a skill, a file of the child and the answer become activities; files of a skill stay silent', () => {
  const { events, lastText } = read(agyFixture('skill'));
  assert.deepEqual(events[0], { type: 'usage', model: 'gemini-4-hydrogen-low' });
  assert.deepEqual(activities(events), [
    { type: 'skill', name: 'probe-skill' },
    { type: 'read', file: 'inside.txt' },
    { type: 'readDone', file: 'inside.txt' },
    { type: 'answer' },
  ]);
  assert.equal(lastText, 'The three words are there.\n');
});

test('a refused read is readFailed', () => {
  assert.deepEqual(activities(read(agyFixture('refused-read')).events), [
    { type: 'read', file: 'notes.txt' },
    { type: 'readFailed', file: 'notes.txt' },
  ]);
});

test('a read whose end arrives before its start shows only the end, and both are checked', () => {
  const { events, reads } = read([readStep('DONE'), readStep('ACTIVE')].join('\n'));
  assert.deepEqual(activities(events), [{ type: 'readDone', file: 'a.png' }]);
  assert.deepEqual(reads, ['/kid/a.png', '/kid/a.png']);
});

test('a drawing of the app is an activity', () => {
  const draw = { step_index: 1, state: 'ACTIVE', step_type: 'tool', tool_name: 'call_mcp_tool' };
  const { events } = read(step({ ...draw, tool_info: { parameters: { ToolName: 'draw_representation' } } }));
  assert.deepEqual(activities(events), [{ type: 'drawing' }]);
});

test('a result carries the structured output', () => {
  assert.deepEqual(read(agyFixture('json')).results, [{ ok: true, structured: { words: ['chat', 'chien'] } }]);
});

test('each turn reports its own tokens, not the sum of the conversation', () => {
  const { events } = read(agyFixture('turn1') + agyFixture('turn2'));
  assert.deepEqual(
    events.filter((e) => e.type === 'usage' && e.inputTokens !== undefined),
    [
      { type: 'usage', inputTokens: 3542, outputTokens: 34 },
      { type: 'usage', inputTokens: 2314, outputTokens: 25 },
    ],
  );
});

test('an error result keeps its text', () => {
  assert.deepEqual(read(agyFixture('interrupted')).results, [{ ok: false, error: 'interrupted' }]);
  const [badModel] = read(agyFixture('bad-model')).results;
  assert.match(badModel.ok ? '' : badModel.error, /^invalid model selection/);
});

test('a used-up quota is a limit event', () => {
  const error = 'RESOURCE_EXHAUSTED: You have exhausted your capacity on this model.';
  const { events, results } = read(JSON.stringify({ event: 'result', result: { status: 'ERROR', error } }));
  assert.deepEqual(events.at(-1), { type: 'limit', level: 'exhausted' });
  assert.deepEqual(results, [{ ok: false, error }]);
});

test('unknown events change nothing', () => {
  assert.deepEqual(read('{"event":"new"}\n{"event":"step_update"}\n{}').events, []);
});
