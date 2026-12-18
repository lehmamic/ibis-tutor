import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { FAKE_CAPABILITIES, FakeAgent, type FakeReply, replyWith } from '../../../../../test/fakes/FakeAgent.ts';
import { rosterOf } from '../../../../../test/fakes/rosterOf.ts';
import type { AgentEvent, AgentTask } from '../../../application/abstractions/IAgent.ts';
import type { AgentId } from '../../../domain/agents/types.ts';
import { withForcedLimit } from './forcedLimit.ts';

const HOUR_MS = 3_600_000;
const inAnHour = () => new Date(Date.now() + HOUR_MS).toISOString();
const usedUp =
  (resetsAt?: string): FakeReply =>
  (task) => {
    task.onEvent?.({ type: 'error', kind: 'exhausted', message: 'limit', resetsAt, ended: true });
    return { ok: false, kind: 'exhausted', error: 'limit', resetsAt };
  };
const settle = () => new Promise((resolve) => setImmediate(resolve));

function order(more: Partial<AgentTask> = {}) {
  const events: AgentEvent[] = [];
  const task: AgentTask = {
    kind: 'material',
    jobId: 'job-1',
    instructions: 'order',
    prompt: 'Fractions',
    folder: '/nowhere',
    access: { skills: true, appTools: { url: 'http://127.0.0.1:1/mcp', token: 'secret', callId: 'call-1' } },
    onEvent: (e) => events.push(e),
    ...more,
  };
  return { task, events };
}

test('the first agent is used up: the second finishes the order, and the first is locked until its reset', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2030-01-01T10:00:00.000Z') });
  try {
    const reset = inAnHour();
    const [first, second] = [new FakeAgent(usedUp(reset)), new FakeAgent(replyWith('done'))];
    const { roster, limits, logger } = rosterOf(first, second);
    const { task, events } = order();
    assert.deepEqual(await roster.ask(task), { ok: true, text: 'done' });
    assert.equal(second.asked[0].prompt, task.prompt);
    assert.deepEqual(second.asked[0].access, task.access);
    assert.equal(limits.lockedUntil('claude'), reset);
    assert.deepEqual(events, [
      { type: 'activity', activity: { type: 'agent', agent: 'claude' } },
      { type: 'activity', activity: { type: 'agent', agent: 'antigravity', insteadOf: 'claude' } },
    ]);

    await roster.ask(order().task);
    assert.deepEqual([first.asked.length, second.asked.length], [1, 2]);
    assert.deepEqual(
      logger.entries.map((e) => [e.area, e.event]),
      [
        ['claude', 'agent.locked'],
        ['antigravity', 'agent.switched'],
        ['antigravity', 'agent.switched'],
      ],
    );
    assert.deepEqual(logger.entries[1].fields, {
      from: 'claude',
      to: 'antigravity',
      reason: 'exhausted',
      kind: 'material',
      jobId: 'job-1',
      correlationId: 'call-1',
    });

    mock.timers.tick(HOUR_MS);
    first.reply = replyWith('back');
    assert.deepEqual(await roster.ask(order().task), { ok: true, text: 'back' });
  } finally {
    mock.timers.reset();
  }
});

test('without a reset the usage of the agent extends the lock, up to the earliest empty bucket', async () => {
  const [soon, late] = [inAnHour(), new Date(Date.now() + 5 * HOUR_MS).toISOString()];
  const { roster, limits } = rosterOf(new FakeAgent(usedUp()), new FakeAgent(replyWith('done')), {
    usage: async () => ({
      known: true,
      buckets: [
        { name: 'A', remaining: 0, resetsAt: late },
        { name: 'B', remaining: 0, resetsAt: soon },
        { name: 'C', remaining: 0.5, resetsAt: late },
      ],
    }),
  });
  await roster.ask(order().task);
  await settle();
  assert.equal(limits.lockedUntil('claude'), soon);
});

test('the fixed lock stays when the usage has something left or cannot be read', async () => {
  for (const usage of [
    async () => ({ known: true, buckets: [{ name: 'A', remaining: 0.1, resetsAt: inAnHour() }] }),
    async () => Promise.reject(new Error('broken')),
  ]) {
    const { roster, limits } = rosterOf(new FakeAgent(usedUp()), new FakeAgent(replyWith('done')), { usage });
    await roster.ask(order().task);
    await settle();
    const minutes = (Date.parse(limits.lockedUntil('claude')!) - Date.now()) / 60_000;
    assert.ok(minutes > 14 && minutes <= 15, String(minutes));
  }
});

test('any other failure is not repeated with another agent', async () => {
  for (const kind of ['failed', 'timeout', 'cancelled'] as const) {
    const second = new FakeAgent(replyWith('done'));
    const { roster, limits } = rosterOf(new FakeAgent(() => ({ ok: false, kind, error: 'no' })), second);
    assert.deepEqual(await roster.ask(order().task), { ok: false, kind, error: 'no' });
    assert.equal(second.asked.length, 0, kind);
    assert.equal(limits.of('claude'), undefined);
  }
});

test('a setup problem is not repeated, but asks the setup to look again', async () => {
  const second = new FakeAgent(replyWith('done'));
  const broken = new FakeAgent(() => ({ ok: false, kind: 'failed', error: 'no', setup: 'notLoggedIn' }));
  const { roster, rechecks } = rosterOf(broken, second);
  await roster.ask(order().task);
  assert.deepEqual([second.asked.length, rechecks.count], [0, 1]);
});

test('an order that was cancelled meanwhile goes to no other agent', async () => {
  const stop = new AbortController();
  const second = new FakeAgent(replyWith('done'));
  const first = new FakeAgent((task) => {
    stop.abort();
    return usedUp()(task);
  });
  const { roster, limits } = rosterOf(first, second);
  const reply = await roster.ask(order({ signal: stop.signal }).task);
  assert.equal(!reply.ok && reply.kind, 'cancelled');
  assert.equal(second.asked.length, 0);
  assert.ok(limits.lockedUntil('claude'));
});

test('a call that succeeds after a refusal (paid overage) locks nothing, and a warning is only shown', async () => {
  const first = new FakeAgent((task) => {
    task.onEvent?.({ type: 'limit', level: 'exhausted' });
    return { ok: true, text: 'done' };
  });
  const { roster, limits } = rosterOf(first);
  assert.equal((await roster.ask(order().task)).ok, true);
  assert.equal(limits.of('claude'), undefined);
  first.reply = (task) => {
    task.onEvent?.({ type: 'limit', level: 'warning' });
    return { ok: true, text: 'done' };
  };
  await roster.ask(order().task);
  await roster.ask(order().task);
  assert.deepEqual(limits.of('claude'), { level: 'warning' });
  assert.equal(first.asked.length, 3);
});

test('when every agent is used up the order fails with the time of the reset, and asks nobody again', async () => {
  const reset = inAnHour();
  const [first, second] = [new FakeAgent(usedUp(reset)), new FakeAgent(usedUp(reset))];
  const { roster } = rosterOf(first, second);
  for (const _ of [1, 2]) {
    const { task, events } = order();
    const reply = await roster.ask(task);
    assert.ok(!reply.ok);
    assert.match(reply.error, /^Das Kontingent von Claude Code und Antigravity ist aufgebraucht, neu ab .+\.$/);
    assert.deepEqual([reply.kind, reply.resetsAt], ['exhausted', reset]);
    assert.equal(events.at(-1)?.type, 'error');
  }
  assert.deepEqual([first.asked.length, second.asked.length], [1, 1]);
});

test('an order no agent can do fails at once with a clear message', async () => {
  const offline = new FakeAgent(replyWith('done'), { ...FAKE_CAPABILITIES, web: false });
  const online = new FakeAgent(replyWith('done'));
  const { roster, state } = rosterOf(online, offline);
  const search = () => roster.ask(order({ access: { web: true } }).task);
  state.states.claude = 'loggedOut';
  assert.deepEqual(await search(), {
    ok: false,
    kind: 'failed',
    setup: 'notLoggedIn',
    error: 'Claude Code ist nicht angemeldet.',
  });
  state.list = [{ id: 'antigravity', enabled: true }];
  assert.deepEqual(await search(), {
    ok: false,
    kind: 'failed',
    error: 'Kein eingeschalteter Agent kann im Internet suchen.',
  });
  assert.equal(offline.asked.length + online.asked.length, 0);
});

test('an order refused because no agent is ready asks the setup to look again, any other refusal does not', async () => {
  const { roster, rechecks, state, limits } = rosterOf(
    new FakeAgent(replyWith('done')),
    new FakeAgent(replyWith('done'), { ...FAKE_CAPABILITIES, web: false }),
  );
  state.states = { claude: 'loggedOut', antigravity: 'missing', codex: 'missing' };
  assert.equal((await roster.ask(order().task)).ok, false);
  assert.equal(rechecks.count, 1);

  state.states = { claude: 'ready', antigravity: 'ready', codex: 'missing' };
  assert.equal((await roster.ask(order().task)).ok, true);
  limits.lock('claude');
  limits.lock('antigravity');
  const usedUpReply = await roster.ask(order().task);
  assert.equal(!usedUpReply.ok && usedUpReply.kind, 'exhausted');
  state.list = [{ id: 'antigravity', enabled: true }];
  const notAble = await roster.ask(order({ access: { web: true } }).task);
  assert.equal(!notAble.ok && notAble.kind, 'failed');
  assert.equal(rechecks.count, 1);
});

test('an agent without jobs gets no job, but a conversation', async () => {
  const [first, second] = [new FakeAgent(), new FakeAgent(replyWith('done'))];
  const { roster } = rosterOf(first, second, {
    list: [
      { id: 'claude', enabled: true, jobs: false },
      { id: 'antigravity', enabled: true },
    ],
  });
  await roster.ask(order().task);
  roster.converse({
    kind: 'talk',
    kidId: 'kim',
    instructions: 'Talk.',
    appTools: { url: '', token: '', callId: 'e1' },
    recap: () => '',
    onEvent: () => {},
  });
  assert.deepEqual([first.asked.length, second.asked.length, first.sessions.length], [0, 1, 1]);
});

test('with a forced limit on Claude the next agent of the list gets the order and the conversation', async () => {
  const orders: [list: AgentId[], next: 'codex' | 'antigravity'][] = [
    [['claude', 'codex'], 'codex'],
    [['claude', 'antigravity', 'codex'], 'antigravity'],
    [['claude', 'codex', 'antigravity'], 'codex'],
  ];
  for (const [ids, next] of orders) {
    const [claude, antigravity, codex] = [0, 1, 2].map(() => new FakeAgent(replyWith('done')));
    const list = ids.map((id) => ({ id, enabled: true }));
    const states = { claude: 'ready', antigravity: 'ready', codex: 'ready' } as const;
    const forced = withForcedLimit('claude', claude, () => 'claude=60');
    const { roster } = rosterOf(forced, antigravity, { list, states }, codex);
    const session = roster.converse({
      kind: 'practice',
      kidId: 'kim',
      instructions: 'Practise.',
      appTools: { url: '', token: '', callId: 'e1' },
      recap: () => 'recap',
      onEvent: () => {},
    });
    session.send('one');
    await settle();
    assert.equal((await roster.ask(order().task)).ok, true);
    const [used, unused] = next === 'codex' ? [codex, antigravity] : [antigravity, codex];
    assert.deepEqual(used.sessions[0].sent, ['recap\n\none'], ids.join());
    assert.equal(used.asked.length, 1, ids.join());
    assert.deepEqual(
      [claude, unused].map((a) => a.asked.length + a.sessions.length),
      [0, 0],
      ids.join(),
    );
  }
});
