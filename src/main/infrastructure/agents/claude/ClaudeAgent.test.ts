import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../../test/helpers/tempIbisHome.ts';
import type { AgentConversationJob, AgentTask } from '../../../application/abstractions/IAgent.ts';
import type { AskOptions } from './claudeAsk.ts';
import type { ClaudeCallSettings } from './claudeCall.ts';
import type { ConversationOptions } from './claudeConversation.ts';

await useTempIbisHome('ibis-claude-agent-');
delete process.env.IBIS_TUTOR_MODEL;
const { ClaudeAgent } = await import('./ClaudeAgent.ts');
const { claudeTools } = await import('./claudeArgs.ts');
const settings = await import('../../settings/settings.ts');
const { kidFolder } = await import('../../persistence/storage.ts');

const TASK: AgentTask = {
  kind: 'lesson',
  instructions: 'Teach.',
  prompt: 'Fractions',
  folder: '/tmp',
  effort: 'high',
};

const APP_TOOLS = { url: 'http://127.0.0.1:1/mcp', token: 'secret', callId: 'e1' };

function agentWith(call: () => ClaudeCallSettings, skillScripts = true) {
  const asked: AskOptions[] = [];
  const conversations: ConversationOptions[] = [];
  const agent = new ClaudeAgent({
    ask: async (options) => {
      asked.push(options);
      return { ok: true, text: '' };
    },
    converse: (options) => {
      conversations.push(options);
      return { send: () => {}, cancel: () => {}, close: () => {} };
    },
    call,
    skillScripts: () => skillScripts,
  });
  return { agent, asked, conversations };
}

const conversation = (kind: AgentConversationJob['kind']): AgentConversationJob => ({
  kind,
  kidId: 'kid-a',
  instructions: 'order',
  appTools: APP_TOOLS,
  recap: () => '',
  onEvent: () => {},
});

test('the model and the effort of the settings reach a job without its own effort', async () => {
  const { agent, asked } = agentWith(() => ({ model: 'opus', effort: 'low' }));
  await agent.ask({ ...TASK, effort: undefined });
  assert.deepEqual([asked[0].model, asked[0].effort, asked[0].prompt], ['opus', 'low', 'Fractions']);
});

test('a job with its own effort keeps it over the settings, as the effort Claude Code knows', async () => {
  const { agent, asked } = agentWith(() => ({ model: 'opus', effort: 'low' }));
  await agent.ask(TASK);
  await agent.ask({ ...TASK, effort: 'normal' });
  assert.deepEqual(
    asked.map((a) => [a.model, a.effort]),
    [
      ['opus', 'high'],
      ['opus', 'medium'],
    ],
  );
});

test('without an effort in the settings or the job none is set', async () => {
  const { agent, asked } = agentWith(() => ({ model: 'sonnet' }));
  await agent.ask({ ...TASK, effort: undefined });
  assert.deepEqual([asked[0].model, asked[0].effort], ['sonnet', undefined]);
});

test('a change in the settings counts for the next job and the next conversation', async () => {
  const now: ClaudeCallSettings = { model: 'sonnet' };
  const { agent, asked, conversations } = agentWith(() => ({ ...now }));
  await agent.ask(TASK);
  agent.converse(conversation('talk'));
  now.model = 'haiku';
  now.effort = 'low';
  await agent.ask(TASK);
  agent.converse(conversation('practice'));
  assert.deepEqual(
    asked.map((a) => a.model),
    ['sonnet', 'haiku'],
  );
  assert.deepEqual(
    conversations.map((c) => [c.kind, c.model, c.effort]),
    [
      ['talk', 'sonnet', undefined],
      ['practice', 'haiku', 'low'],
    ],
  );
});

test('the saved settings reach the call: model and effort as Claude Code knows them', async () => {
  await settings.saveSettings({ agents: [{ id: 'claude', enabled: true, model: 'opus', effort: 'normal' }] });
  const asked: AskOptions[] = [];
  const agent = new ClaudeAgent({
    ask: async (options) => {
      asked.push(options);
      return { ok: true, text: '' };
    },
  });
  await agent.ask({ ...TASK, effort: undefined });
  assert.deepEqual([asked[0].model, asked[0].effort], ['opus', 'medium']);
});

test('a conversation runs in the kid folder, reads files, loads skills with their scripts and reaches the app tools', () => {
  const { agent, conversations } = agentWith(() => ({ model: 'sonnet' }));
  agent.converse(conversation('talk'));
  assert.equal(conversations[0].folder, kidFolder('kid-a'));
  assert.equal(conversations[0].kidId, 'kid-a');
  assert.deepEqual(conversations[0].access, {
    readFiles: true,
    skills: true,
    skillScripts: true,
    appTools: APP_TOOLS,
  });
  assert.deepEqual(claudeTools(conversations[0].access), {
    tools: ['Read', 'Skill'],
    allowed: ['Skill', 'mcp__ibis'],
    scripts: true,
  });
});

test('without ready skill scripts a job and a conversation run without them', async () => {
  const { agent, asked, conversations } = agentWith(() => ({ model: 'sonnet' }), false);
  await agent.ask({ ...TASK, access: { skills: true, skillScripts: true, appTools: APP_TOOLS } });
  agent.converse(conversation('practice'));
  assert.deepEqual(asked[0].access, { skills: true, appTools: APP_TOOLS });
  assert.deepEqual(conversations[0].access, { readFiles: true, skills: true, appTools: APP_TOOLS });
  assert.equal(claudeTools(asked[0].access).scripts, false);
});
