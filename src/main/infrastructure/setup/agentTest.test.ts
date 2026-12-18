import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentReply, AgentTask } from '../../application/abstractions/IAgent.ts';
import { testAgent } from './agentTest.ts';

const runner = (reply: AgentReply) => {
  const asked: AgentTask[] = [];
  return { asked, ask: async (task: AgentTask) => (asked.push(task), reply) };
};

test('a working agent gives ok with the duration of a short call without tools', async () => {
  const r = runner({ ok: true, text: 'OK' });
  const result = await testAgent(r);
  assert.equal(result.ok, true);
  assert.equal(typeof result.durationMs, 'number');
  assert.equal(r.asked[0].kind, 'test');
  assert.equal(r.asked[0].access, undefined);
});

test('a failing call gives its reason', async () => {
  const result = await testAgent(runner({ ok: false, error: 'x', kind: 'failed', setup: 'notLoggedIn' }));
  assert.deepEqual({ ok: result.ok, reason: !result.ok && result.reason }, { ok: false, reason: 'notLoggedIn' });
});

test('the fake mode answers without calling the agent', async () => {
  const r = runner({ ok: true, text: 'OK' });
  assert.equal((await testAgent(r, 'ready')).ok, true);
  assert.equal((await testAgent(r, 'missing')).ok, false);
  assert.equal(r.asked.length, 0);
});

test('a limit the agent reports during the call comes with the result', async () => {
  const ask = async (task: AgentTask): Promise<AgentReply> => {
    task.onEvent?.({ type: 'limit', level: 'warning', resetsAt: '2026-12-22T17:00:00.000Z' });
    return { ok: true, text: 'OK' };
  };
  assert.deepEqual((await testAgent({ ask })).limit, { level: 'warning', resetsAt: '2026-12-22T17:00:00.000Z' });
});
