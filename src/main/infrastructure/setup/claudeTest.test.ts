import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentReply, AgentTask } from '../../application/abstractions/IAgent.ts';
import { testClaude } from './claudeTest.ts';

const runner = (reply: AgentReply) => {
  const asked: AgentTask[] = [];
  return { asked, ask: async (task: AgentTask) => (asked.push(task), reply) };
};

test('a working Claude Code gives ok with the duration of a short call without tools', async () => {
  const r = runner({ ok: true, text: 'OK' });
  const result = await testClaude(r, undefined);
  assert.equal(result.ok, true);
  assert.equal(typeof result.durationMs, 'number');
  assert.equal(r.asked[0].kind, 'test');
  assert.equal(r.asked[0].access, undefined);
});

test('a failing call gives its reason', async () => {
  const result = await testClaude(runner({ ok: false, error: 'x', kind: 'failed', setup: 'notLoggedIn' }), undefined);
  assert.deepEqual({ ok: result.ok, reason: !result.ok && result.reason }, { ok: false, reason: 'notLoggedIn' });
});

test('the fake mode answers without calling Claude', async () => {
  const r = runner({ ok: true, text: 'OK' });
  assert.equal((await testClaude(r, 'ready')).ok, true);
  assert.equal((await testClaude(r, 'missing')).ok, false);
  assert.equal(r.asked.length, 0);
});
