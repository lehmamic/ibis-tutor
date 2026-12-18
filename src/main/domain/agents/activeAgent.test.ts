import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activeAgent } from './activeAgent.ts';
import type { AgentState } from './agentState.ts';
import type { AgentId, AgentSettings } from './types.ts';

const BOTH: AgentId[] = ['claude', 'antigravity'];
const states = (claude: AgentState, antigravity: AgentState) => (id: AgentId) =>
  id === 'claude' ? claude : antigravity;
const list = (...agents: [AgentId, boolean][]): AgentSettings[] => agents.map(([id, enabled]) => ({ id, enabled }));

test('the first enabled agent that is ready works', () => {
  const both = list(['antigravity', true], ['claude', true]);
  assert.equal(activeAgent(both, states('ready', 'ready'), BOTH), 'antigravity');
});

test('an agent that is logged out, missing or too old is never active while another one is ready', () => {
  const both = list(['antigravity', true], ['claude', true]);
  for (const state of ['loggedOut', 'missing', 'tooOld', 'checking'] as const)
    assert.equal(activeAgent(both, states('ready', state), BOTH), 'claude', state);
});

test('a ready agent that is switched off does not work', () => {
  const off = list(['antigravity', true], ['claude', false]);
  assert.equal(activeAgent(off, states('ready', 'loggedOut'), BOTH), 'antigravity');
});

test('without a ready agent the first enabled one is named', () => {
  const both = list(['antigravity', true], ['claude', true]);
  assert.equal(activeAgent(both, states('missing', 'loggedOut'), BOTH), 'antigravity');
});

test('an agent without an adapter is never active', () => {
  const both = list(['antigravity', true], ['claude', true]);
  assert.equal(activeAgent(both, states('missing', 'ready'), ['claude']), 'claude');
  assert.equal(
    activeAgent(list(['antigravity', true], ['claude', false]), states('missing', 'ready'), ['claude']),
    'claude',
  );
});
