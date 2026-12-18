import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agentOf, cleanAgents, defaultAgent, validModelName } from './agents.ts';

const OFF = [
  { id: 'antigravity', enabled: false },
  { id: 'codex', enabled: false },
];

test('agents: broken entries, unknown ids and duplicates are left out, never a crash', () => {
  assert.deepEqual(
    cleanAgents([
      null,
      'claude',
      { id: 'robot', enabled: true },
      { id: 'claude', enabled: true, model: 'opus', effort: 'high', jobs: false },
      { id: 'claude', enabled: false, model: 'haiku' },
    ]),
    [{ id: 'claude', enabled: true, model: 'opus', effort: 'high', jobs: false }, ...OFF],
  );
  assert.deepEqual(cleanAgents([{ id: 'claude', model: 'rm -rf /', effort: 'max', jobs: 'yes' }]), [
    { id: 'claude', enabled: true },
    ...OFF,
  ]);
});

test('agents: an empty or broken list still has one enabled agent', () => {
  assert.deepEqual(cleanAgents(undefined), [{ id: 'claude', enabled: true }, ...OFF]);
  assert.deepEqual(cleanAgents({ id: 'claude' }), [{ id: 'claude', enabled: true }, ...OFF]);
  assert.deepEqual(cleanAgents([{ id: 'claude', enabled: false, model: 'opus' }]), [
    { id: 'claude', enabled: true, model: 'opus' },
    ...OFF,
  ]);
});

test('agents: the first enabled agent is the default', () => {
  assert.equal(defaultAgent([{ id: 'claude', enabled: true }]).id, 'claude');
  assert.equal(defaultAgent([]).id, 'claude');
  assert.equal(agentOf([{ id: 'claude', enabled: true, model: 'opus' }], 'claude').model, 'opus');
});

test('agents: model names are safe on a command line', () => {
  for (const name of ['sonnet', 'claude-sonnet-5-5', 'sonnet[1m]', 'gemini-4-hydrogen-high'])
    assert.equal(validModelName(name), true, name);
  for (const name of ['', 'rm -rf /', '-p', 'a'.repeat(61), 42])
    assert.equal(validModelName(name), false, String(name));
});
