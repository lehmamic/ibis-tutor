import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentState } from './agentState.ts';
import { proposeAgent } from './proposeAgent.ts';
import type { AgentId } from './types.ts';

const BOTH: AgentId[] = ['claude', 'antigravity'];

const CASES: [claude: AgentState, antigravity: AgentState, proposed: AgentId][] = [
  ['ready', 'ready', 'claude'],
  ['loggedOut', 'ready', 'antigravity'],
  ['missing', 'loggedOut', 'antigravity'],
  ['missing', 'tooOld', 'antigravity'],
  ['loggedOut', 'loggedOut', 'claude'],
  ['missing', 'missing', 'claude'],
];

test('a ready agent is proposed first, then an installed one, then Claude', () => {
  for (const [claude, antigravity, proposed] of CASES)
    assert.equal(
      proposeAgent((id) => (id === 'claude' ? claude : antigravity), BOTH),
      proposed,
      `${claude}, ${antigravity}`,
    );
});

test('Codex is proposed when only Codex is logged in', () => {
  const stateOf = (id: AgentId): AgentState => (id === 'codex' ? 'ready' : 'loggedOut');
  assert.equal(proposeAgent(stateOf, [...BOTH, 'codex']), 'codex');
});

test('an agent that cannot run Ibis is never proposed', () => {
  assert.equal(
    proposeAgent((id) => (id === 'claude' ? 'missing' : 'ready'), ['claude']),
    'claude',
  );
});
