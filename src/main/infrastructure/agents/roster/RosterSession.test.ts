import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeAgent } from '../../../../../test/fakes/FakeAgent.ts';
import { rosterOf, type RosterRoom } from '../../../../../test/fakes/rosterOf.ts';
import type { AgentEvent } from '../../../application/abstractions/IAgent.ts';

const APP_TOOLS = { url: 'http://127.0.0.1:1/mcp', token: 'secret', callId: 'e1' };
const SWITCHED = { type: 'activity', activity: { type: 'agent', agent: 'antigravity', insteadOf: 'claude' } };
const usedUp = (ended: boolean): AgentEvent => ({ type: 'error', kind: 'exhausted', message: 'limit', ended });
const settle = () => new Promise((resolve) => setImmediate(resolve));

function talk(room: Partial<RosterRoom> = {}, before: (r: ReturnType<typeof rosterOf>) => void = () => {}) {
  const [first, second] = [new FakeAgent(), new FakeAgent()];
  const all = rosterOf(first, second, room);
  before(all);
  const events: AgentEvent[] = [];
  const session = all.roster.converse({
    kind: 'talk',
    kidId: 'kim',
    instructions: 'Talk.',
    appTools: APP_TOOLS,
    recap: () => 'recap',
    onEvent: (e) => events.push(e),
  });
  return { ...all, first, second, events, session };
}

test('a turn that fails on the quota goes on with the next agent: same tools, the history and the open message', () => {
  const { first, second, events, session, limits, logger } = talk();
  session.send('one');
  first.sessions[0].job.onTurnEnd(true);
  session.send('two');
  first.sessions[0].job.onEvent(usedUp(false));
  assert.equal(first.sessions[0].cancelled, true);
  assert.ok(limits.lockedUntil('claude'));
  assert.deepEqual(second.sessions[0].sent, ['recap\n\ntwo']);
  assert.deepEqual(second.sessions[0].job.appTools, APP_TOOLS);
  second.sessions[0].job.onTurnEnd(true);
  session.send('three');
  assert.deepEqual(second.sessions[0].sent, ['recap\n\ntwo', 'three']);
  assert.deepEqual(events, [{ type: 'done', ended: false }, SWITCHED, { type: 'done', ended: false }]);
  const switched = logger.entries.find((e) => e.event === 'agent.switched');
  assert.deepEqual([switched?.fields?.kid, switched?.fields?.correlationId], ['kim', 'e1']);
});

test('a process that ends on the quota in the middle of a turn switches too', () => {
  const { first, second, events, session } = talk();
  session.send('one');
  first.sessions[0].job.onEvent(usedUp(true));
  assert.deepEqual(second.sessions[0].sent, ['recap\n\none']);
  assert.deepEqual(events, [SWITCHED]);
});

test('nothing the old session still reports reaches the conversation', () => {
  const { first, events, session } = talk();
  session.send('one');
  first.sessions[0].job.onEvent(usedUp(false));
  first.sessions[0].job.onTurnEnd(true);
  first.sessions[0].job.onExit('gone');
  assert.deepEqual(events, [SWITCHED]);
});

test('an agent a job locked meanwhile gets no further message when another one is free', () => {
  const { first, second, session, limits } = talk();
  session.send('one');
  first.sessions[0].job.onTurnEnd(true);
  limits.lock('claude');
  session.send('two');
  assert.deepEqual(first.sessions[0].sent, ['one']);
  assert.equal(first.sessions[0].cancelled, true);
  assert.deepEqual(second.sessions[0].sent, ['recap\n\ntwo']);
});

test('when no other agent is left the conversation ends with the time of the reset', () => {
  const { first, second, events, session } = talk();
  session.send('one');
  first.sessions[0].job.onEvent(usedUp(false));
  second.sessions[0].job.onEvent(usedUp(false));
  const last = events.at(-1);
  assert.ok(last?.type === 'error');
  assert.deepEqual([last.kind, last.ended, !!last.resetsAt], ['exhausted', true, true]);
  assert.match(last.message, /aufgebraucht, neu ab/);
  assert.deepEqual([first.sessions.length, second.sessions.length], [1, 1]);
  session.send('two');
  assert.deepEqual(second.sessions[0].sent.length, 1);
});

test('a conversation starts with the stand-in while the first agent is locked', () => {
  const { first, second, session } = talk({}, ({ limits }) => limits.lock('claude'));
  session.send('one');
  assert.equal(first.sessions.length, 0);
  assert.deepEqual(second.sessions[0].sent, ['one']);
});

test('without a ready agent the conversation ends with the reason, and no agent starts', async () => {
  const { first, second, events, session } = talk({
    states: { claude: 'missing', antigravity: 'loggedOut', codex: 'missing' },
  });
  session.send('one');
  assert.deepEqual(events, []);
  await settle();
  assert.deepEqual(events, [
    { type: 'error', kind: 'failed', setup: 'notFound', message: 'Claude Code ist nicht installiert.', ended: true },
  ]);
  assert.equal(first.sessions.length + second.sessions.length, 0);
});

test('any other failed turn stays with its agent, and a setup problem asks the setup to look again', () => {
  const { first, second, events, session, rechecks } = talk();
  session.send('one');
  first.sessions[0].job.onTurnEnd(false, 'Overloaded');
  first.sessions[0].job.onEvent({ type: 'error', kind: 'failed', setup: 'notLoggedIn', message: 'x', ended: true });
  assert.deepEqual(
    events.map((e) => e.type === 'error' && e.message),
    ['Overloaded', 'x'],
  );
  assert.deepEqual([second.sessions.length, rechecks.count], [0, 1]);
});

test('cancel and close reach the agent that runs now, and nothing is reported afterwards', () => {
  for (const end of ['cancel', 'close'] as const) {
    const { first, second, events, session } = talk();
    session.send('one');
    first.sessions[0].job.onEvent(usedUp(false));
    session[end]();
    assert.equal(second.sessions[0].stopped, true);
    second.sessions[0].job.onExit();
    assert.deepEqual(events, [SWITCHED]);
  }
});
