import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ClaudeActivity } from '../../application/abstractions/IClaudeRunner.ts';
import { activityReader } from './claudeActivity.ts';

const toolUse = (id: string, name: string, input: object) => ({
  type: 'assistant',
  message: {
    content: [
      { type: 'text', text: 'Ich lese.' },
      { type: 'tool_use', id, name, input },
    ],
  },
});
const toolResult = (id: string, isError = false) => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError }] },
});

function read(events: object[]): ClaudeActivity[] {
  const seen: ClaudeActivity[] = [];
  const reader = activityReader((a) => seen.push(a));
  for (const e of events) reader(e as Record<string, unknown>);
  return seen;
}

test('reads, skills and the start of a text become activities, in order', () => {
  assert.deepEqual(
    read([
      toolUse('t1', 'Read', { file_path: '/data/kid/material/123~seite.jpg' }),
      toolResult('t1'),
      toolUse('t2', 'Read', { file_path: 'material/b.pdf' }),
      toolResult('t2', true),
      toolUse('t3', 'Skill', { skill: 'ibis:solve-math-rigorously' }),
      { type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text' } } },
    ]),
    [
      { type: 'read', file: '123~seite.jpg' },
      { type: 'readDone', file: '123~seite.jpg' },
      { type: 'read', file: 'b.pdf' },
      { type: 'readFailed', file: 'b.pdf' },
      { type: 'skill', name: 'ibis:solve-math-rigorously' },
      { type: 'answer' },
    ],
  );
});

test('unknown or broken events are ignored', () => {
  assert.deepEqual(
    read([
      { type: 'system' },
      { type: 'assistant', message: { content: 'x' } },
      { type: 'assistant', message: { content: [null, { type: 'tool_use', name: 'Read', input: {} }] } },
      toolResult('unknown'),
      { type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'tool_use' } } },
      { type: 'stream_event', event: null },
    ]),
    [],
  );
});

test('a call to the drawing tool becomes the drawing step', () => {
  assert.deepEqual(read([toolUse('t1', 'mcp__ibis__draw_representation', { values: {} })]), [{ type: 'drawing' }]);
});
