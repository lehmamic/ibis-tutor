import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ClaudeTask } from '../../application/abstractions/IClaudeRunner.ts';
import type { ClaudeCallSettings } from '../agents/claude/claudeCall.ts';
import type { AskOptions } from './claude.ts';
import { CliClaudeRunner } from './CliClaudeRunner.ts';

const TASK: ClaudeTask = {
  kind: 'lesson',
  instructions: 'Teach.',
  prompt: 'Fractions',
  folder: '/tmp',
  effort: 'high',
};

function runner(settings: ClaudeCallSettings) {
  const asked: AskOptions[] = [];
  const claude = new CliClaudeRunner(
    async (options) => {
      asked.push(options);
      return { ok: true, text: '' };
    },
    () => settings,
  );
  return { claude, asked, settings };
}

test('the model and the effort of the settings reach a job without its own effort', async () => {
  const { claude, asked } = runner({ model: 'opus', effort: 'low' });
  await claude.ask({ ...TASK, effort: undefined });
  assert.equal(asked[0].model, 'opus');
  assert.equal(asked[0].effort, 'low');
  assert.equal(asked[0].prompt, 'Fractions');
});

test('a job with its own effort keeps it over the settings', async () => {
  const { claude, asked } = runner({ model: 'opus', effort: 'low' });
  await claude.ask(TASK);
  assert.deepEqual([asked[0].model, asked[0].effort], ['opus', 'high']);
});

test('without an effort in the settings or the job none is set', async () => {
  const { claude, asked } = runner({ model: 'sonnet' });
  await claude.ask({ ...TASK, effort: undefined });
  assert.deepEqual([asked[0].model, asked[0].effort], ['sonnet', undefined]);
});

test('a change in the settings counts for the next job', async () => {
  const { claude, asked, settings } = runner({ model: 'sonnet' });
  await claude.ask(TASK);
  settings.model = 'haiku';
  await claude.ask(TASK);
  assert.deepEqual(
    asked.map((a) => a.model),
    ['sonnet', 'haiku'],
  );
});
