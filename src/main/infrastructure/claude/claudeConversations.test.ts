import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentConversationJob } from '../../application/abstractions/IAgentConversations.ts';
import type { ClaudeCallSettings } from '../agents/claude/claudeCall.ts';
import type { ConversationJob } from './claude.ts';
import { claudeConversations } from './claudeConversations.ts';

const job = (kind: AgentConversationJob['kind']): AgentConversationJob => ({
  kind,
  kidId: 'kid-a',
  instructions: 'order',
  mcpConfig: {},
  onTurnEnd: () => {},
  onExit: () => {},
});

test('each conversation gets the model and the effort of the settings; a change counts for the next one', () => {
  const settings: ClaudeCallSettings = { model: 'opus', effort: 'low' };
  const started: ConversationJob[] = [];
  const start = claudeConversations(
    () => ({ ...settings }),
    (j) => {
      started.push(j);
      return { send: () => {}, stop: () => {} };
    },
  );
  start(job('talk'));
  settings.model = 'haiku';
  delete settings.effort;
  start(job('practice'));
  assert.deepEqual(
    started.map((j) => [j.kind, j.model, j.effort]),
    [
      ['talk', 'opus', 'low'],
      ['practice', 'haiku', undefined],
    ],
  );
});
