import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeAgent, replyWith } from '../../../../../test/fakes/FakeAgent.ts';
import type { AgentEvent } from '../../../application/abstractions/IAgent.ts';
import { forcedLimitOf, withForcedLimit } from './forcedLimit.ts';

const TASK = { kind: 'test', instructions: 'order', prompt: 'hello', folder: '/nowhere' } as const;

test('the variable names the agents, with or without the minutes until the reset', () => {
  assert.equal(forcedLimitOf(undefined, 'claude'), null);
  assert.equal(forcedLimitOf('antigravity', 'claude'), null);
  assert.deepEqual(forcedLimitOf('antigravity=5, claude', 'claude'), {});
  const { resetsAt } = forcedLimitOf('claude=30', 'claude')!;
  assert.ok(Math.abs(Date.parse(resetsAt!) - Date.now() - 30 * 60_000) < 1000);
});

test('a forced call is used up without reaching the agent; without the variable it passes', async () => {
  const inner = new FakeAgent(replyWith('done'));
  let fake: string | undefined = 'claude';
  const agent = withForcedLimit('claude', inner, () => fake);
  const reply = await agent.ask(TASK);
  assert.equal(!reply.ok && reply.kind, 'exhausted');
  assert.equal(inner.asked.length, 0);
  fake = undefined;
  assert.deepEqual(await agent.ask(TASK), { ok: true, text: 'done' });
});

test('the limit can be forced in the middle of a conversation', async () => {
  const inner = new FakeAgent();
  let fake: string | undefined = undefined;
  const events: AgentEvent[] = [];
  const session = withForcedLimit('claude', inner, () => fake).converse({
    kind: 'talk',
    kidId: 'kim',
    instructions: 'Talk.',
    appTools: { url: '', token: '', callId: 'e1' },
    recap: () => '',
    onEvent: (e) => events.push(e),
  });
  assert.equal(inner.sessions.length, 0);
  session.send('one');
  fake = 'claude';
  session.send('two');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(inner.sessions[0].sent, ['one']);
  assert.deepEqual(
    events.map((e) => e.type === 'error' && [e.kind, e.ended]),
    [['exhausted', false]],
  );
  session.cancel();
  assert.equal(inner.sessions[0].cancelled, true);
});
