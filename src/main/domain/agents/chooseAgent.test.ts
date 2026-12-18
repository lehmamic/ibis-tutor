import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentState } from './agentState.ts';
import { activeAgent, type AgentRoom, chooseAgent } from './chooseAgent.ts';
import type { AgentId, AgentSettings } from './types.ts';

const BOTH: AgentId[] = ['claude', 'antigravity'];
const SOON = '2030-01-01T10:00:00.000Z';
const LATE = '2030-01-02T10:00:00.000Z';

type Setting = { states?: [AgentState, AgentState]; list?: AgentSettings[]; locks?: Partial<Record<AgentId, string>> };

const ON: AgentSettings[] = [
  { id: 'claude', enabled: true },
  { id: 'antigravity', enabled: true },
];
const TURNED = [...ON].reverse();
const only = (id: AgentId): AgentSettings[] => ON.map((agent) => ({ ...agent, enabled: agent.id === id }));

const room = ({ states = ['ready', 'ready'], list = ON, locks = {} }: Setting = {}, runnable = BOTH): AgentRoom => ({
  list,
  stateOf: (id) => states[BOTH.indexOf(id)],
  runnable,
  lockedUntil: (id) => locks[id],
});

test('the first agent of the list that is ready works', () => {
  assert.deepEqual(chooseAgent(room()), { id: 'claude' });
  assert.deepEqual(chooseAgent(room({ list: TURNED })), { id: 'antigravity' });
});

test('an agent that is logged out, missing, too old or still checked does not work while another one is ready', () => {
  for (const state of ['loggedOut', 'missing', 'tooOld', 'checking'] as const)
    assert.deepEqual(chooseAgent(room({ list: TURNED, states: ['ready', state] })), { id: 'claude' }, state);
});

test('an agent that is switched off or has no adapter never works', () => {
  assert.deepEqual(chooseAgent(room({ list: only('antigravity') })), { id: 'antigravity' });
  assert.deepEqual(chooseAgent(room({ list: TURNED }, ['claude'])), { id: 'claude' });
  assert.deepEqual(chooseAgent(room({ list: only('antigravity') }, ['claude'])), { reason: 'notAble' });
});

test('an agent that is still checked works when none is ready', () => {
  assert.deepEqual(chooseAgent(room({ states: ['missing', 'checking'] })), { id: 'antigravity' });
});

test('without a ready agent the first one is named with its state', () => {
  assert.deepEqual(chooseAgent(room({ states: ['loggedOut', 'missing'] })), {
    reason: 'notReady',
    id: 'claude',
    state: 'loggedOut',
  });
});

test('a locked agent is skipped, and the choice says in whose place the other one works', () => {
  assert.deepEqual(chooseAgent(room({ locks: { claude: SOON } })), { id: 'antigravity', insteadOf: 'claude' });
  assert.deepEqual(chooseAgent(room({ locks: { antigravity: SOON } })), { id: 'claude' });
});

test('when every ready agent is locked the choice says from when on one works again', () => {
  assert.deepEqual(chooseAgent(room({ locks: { claude: LATE, antigravity: SOON } })), {
    reason: 'exhausted',
    ids: BOTH,
    resetsAt: SOON,
  });
  assert.deepEqual(chooseAgent(room({ states: ['ready', 'loggedOut'], locks: { claude: LATE } })), {
    reason: 'exhausted',
    ids: ['claude'],
    resetsAt: LATE,
  });
});

test('an agent that is not able to do the task is never asked, not even when the able one cannot work', () => {
  const able = (id: AgentId) => id === 'claude';
  assert.deepEqual(chooseAgent(room({ list: TURNED }), { able }), { id: 'claude' });
  assert.deepEqual(chooseAgent(room({ list: only('antigravity') }), { able }), { reason: 'notAble' });
  assert.deepEqual(chooseAgent(room({ locks: { claude: SOON } }), { able }), {
    reason: 'exhausted',
    ids: ['claude'],
    resetsAt: SOON,
  });
});

test('an agent without jobs gets conversations only', () => {
  const list = [{ ...ON[0], jobs: false }, ON[1]];
  assert.deepEqual(chooseAgent(room({ list }), { job: true }), { id: 'antigravity' });
  assert.deepEqual(chooseAgent(room({ list })), { id: 'claude' });
});

test('the active agent is the one that works, or else the one to talk about', () => {
  assert.equal(activeAgent(room({ locks: { claude: SOON } })), 'antigravity');
  assert.equal(activeAgent(room({ locks: { claude: LATE, antigravity: SOON } })), 'claude');
  assert.equal(activeAgent(room({ list: TURNED, states: ['missing', 'loggedOut'] })), 'antigravity');
  assert.equal(activeAgent(room({ list: only('antigravity'), states: ['ready', 'missing'] })), 'antigravity');
  assert.equal(activeAgent(room({ list: only('antigravity') }, ['claude'])), 'claude');
});
