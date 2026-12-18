import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ToolUse } from '../shared/toolUse.ts';
import { toolUseReader } from './claudeToolUse.ts';

const FOLDERS = { folder: '/data/kids/kim', store: '/data/agent-skills' };

const use = (id: string, name: string, input: object) => ({
  type: 'assistant',
  message: { content: [{ type: 'tool_use', id, name, input }] },
});
const result = (id: string, isError = false) => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError }] },
});

function read(events: object[], folders: Parameters<typeof toolUseReader>[0] = FOLDERS) {
  const uses: ToolUse[] = [];
  const reader = toolUseReader(folders, (u) => uses.push(u));
  for (const event of events) reader.read(event as Record<string, unknown>);
  return { uses, counts: reader.counts() };
}

test('a skill counts as loaded only once its result is there, with or without an error', () => {
  const { uses, counts } = read([
    use('t1', 'Skill', { skill: 'teach' }),
    result('t1'),
    use('t2', 'Skill', { command: 'solve-math-rigorously' }),
    result('t2', true),
    use('t3', 'Skill', { skill: 'companion' }),
  ]);
  assert.deepEqual(uses, [
    { type: 'skill', skill: 'teach', ok: true },
    { type: 'skill', skill: 'solve-math-rigorously', ok: false },
  ]);
  assert.deepEqual(counts, { toolCalls: 3, toolErrors: 1 });
});

test('a file of a skill keeps its path in the store, a file of the child only its place', () => {
  const { uses } = read([
    use('t1', 'Read', { file_path: '/data/agent-skills/.claude/skills/teach/references/mission.md' }),
    result('t1'),
    use('t2', 'Read', { file_path: '/data/agent-skills/.agents/skills/teach/SKILL.md' }),
    result('t2'),
    use('t3', 'Read', { file_path: 'material/Brief von Mama.jpg' }),
    result('t3'),
    use('t4', 'Read', { file_path: '/data/kids/sam/profile.json' }),
    result('t4', true),
    use('t5', 'Read', { file_path: '/data/agent-skills/.agents/skills/teach/a secret.md' }),
    result('t5', true),
  ]);
  assert.deepEqual(uses, [
    { type: 'file', place: 'skills', file: 'teach/references/mission.md', ok: true },
    { type: 'file', place: 'skills', file: 'teach/SKILL.md', ok: true },
    { type: 'file', place: 'kid', ok: true },
    { type: 'file', place: 'other', ok: false },
    { type: 'file', place: 'skills', file: 'invalid', ok: false },
  ]);
});

test('a name that is no skill name is not logged, and other tools are only counted', () => {
  const { uses, counts } = read([
    use('t1', 'Skill', { skill: 'Der Hund heisst Bello' }),
    result('t1', true),
    use('t2', 'mcp__ibis__say', { text: 'Hallo' }),
    result('t2'),
    result('unknown'),
  ]);
  assert.deepEqual(uses, [{ type: 'skill', skill: 'invalid', ok: false }]);
  assert.deepEqual(counts, { toolCalls: 2, toolErrors: 1 });
});

test('without a skill store a file outside the folder is other', () => {
  const { uses } = read([use('t1', 'Read', { file_path: '/data/agent-skills/x.md' }), result('t1')], {
    ...FOLDERS,
    store: null,
  });
  assert.deepEqual(uses, [{ type: 'file', place: 'other', ok: true }]);
});
