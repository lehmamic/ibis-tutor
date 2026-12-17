import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agentCall } from '../../../application/settings/agentCall.ts';
import { claudeAgentSetup, claudeEffort } from './ClaudeAgentSetup.ts';

test('the Claude agent takes the saved model, else its default, and IBIS_TUTOR_MODEL wins', () => {
  const setup = claudeAgentSetup({});
  assert.deepEqual(agentCall([], setup), { model: 'sonnet' });
  assert.deepEqual(agentCall([{ id: 'claude', enabled: true, model: 'opus', effort: 'normal' }], setup), {
    model: 'opus',
    effort: 'normal',
  });
  const fixed = claudeAgentSetup({ IBIS_TUTOR_MODEL: 'haiku' });
  assert.equal(fixed.fixedModel, 'haiku');
  assert.equal(agentCall([{ id: 'claude', enabled: true, model: 'opus' }], fixed).model, 'haiku');
  assert.equal(claudeAgentSetup({ IBIS_TUTOR_MODEL: 'rm -rf /' }).fixedModel, null);
});

test('the neutral effort becomes the effort Claude Code knows', () => {
  assert.equal(claudeEffort('low'), 'low');
  assert.equal(claudeEffort('normal'), 'medium');
  assert.equal(claudeEffort('high'), 'high');
  assert.equal(claudeEffort(undefined), undefined);
});

test('the Claude agent offers its models', async () => {
  const setup = claudeAgentSetup({});
  assert.deepEqual(
    (await setup.models()).map((m) => m.id),
    ['sonnet', 'opus', 'haiku'],
  );
});
