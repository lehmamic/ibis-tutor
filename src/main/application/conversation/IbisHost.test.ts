import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeAgent } from '../../../../test/fakes/FakeAgent.ts';
import { rosterOf } from '../../../../test/fakes/rosterOf.ts';
import type { AgentEvent, IAgent } from '../abstractions/IAgent.ts';
import type { IbisEvent } from '../abstractions/IIbisEvents.ts';
import type { ITranscript, TranscriptLine } from '../abstractions/ITranscript.ts';
import { type HostDeps, IbisHost, TALK_MAX_TURNS } from './IbisHost.ts';

function fakeHost(kidId: string, fake = new FakeAgent(), agent: IAgent = fake) {
  const agents = fake.sessions;
  const lines: TranscriptLine[] = [];
  const handedOver: IbisEvent[][] = [];
  const journal: string[] = [];
  let n = 0;
  let millis = 1;
  const transcript: ITranscript = {
    record: async (_kid, talk, from, text) => void lines.push({ at: '', n: ++n, talk, from, text }),
    lastNumber: () => n,
    settled: async () => {},
    change: async (_kid, change) => {
      const kept = await change([...lines]);
      if (kept) lines.splice(0, lines.length, ...kept);
    },
  };
  const deps: HostDeps = {
    wording: { skill: (name) => `<${name}>`, jsonOnly: '<json>' },
    transcript,
    journal: { append: async (_kid, entry) => void journal.push(entry.text) },
    events: { tell: async () => {}, requeue: async () => {} },
    keys: { newId: () => `e${agents.length}`, newToken: () => `token-${agents.length}` },
    stopwatch: { millis: () => millis },
    logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    agent,
    push: () => {},
    openPage: () => {},
    server: {
      add: () => {},
      remove: () => {},
      appTools: () => ({ url: 'http://127.0.0.1/mcp', token: 't', callId: 'e1' }),
    },
    handOver: async (events) => void handedOver.push(events),
  };
  const host = new IbisHost(kidId, deps);
  return {
    host,
    agents,
    lines,
    handedOver,
    journal,
    later: (ms: number) => {
      millis += ms;
    },
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));
const talkOf = (host: IbisHost) =>
  (host as unknown as { talk: { eventsShown(e: IbisEvent[]): void; say(t: string): boolean } | null }).talk;

test('a talk starts with the order of the wording and greets on the page the kid opened', () => {
  const { host, agents } = fakeHost('kid-open');
  host.open('plan');
  assert.equal(agents.length, 1);
  assert.equal(agents[0].job.kind, 'talk');
  assert.match(agents[0].job.instructions, /load the skill <companion>/);
  assert.match(agents[0].sent[0], /page: plan/);
  host.close();
});

test('after the turn limit the talk writes its note and stops; the next message starts a fresh talk', async () => {
  const { host, agents } = fakeHost('kid-limit');
  host.open('today');
  const first = agents[0];
  for (let i = 0; i < TALK_MAX_TURNS - 1; i++) {
    host.kidSays('Frage ' + i, 'today');
    first.job.onTurnEnd(true);
  }
  first.job.onTurnEnd(true);
  await flush();
  assert.match(first.sent.at(-1)!, /Write your note/);
  first.job.onTurnEnd(true);
  await flush();
  assert.equal(first.stopped, true);
  host.kidSays('Noch eine Frage', 'today');
  assert.equal(agents.length, 2);
  assert.match(agents[1].sent[0], /A new conversation starts/);
  host.close();
});

test('shown events are handed over only after a good turn', () => {
  const { host, agents, handedOver } = fakeHost('kid-events');
  host.open('today');
  const events = [{ at: '2026-12-17T10:00:00.000Z', text: 'Kid added exam' }];
  talkOf(host)!.eventsShown(events);
  agents[0].job.onTurnEnd(false, 'broken');
  assert.deepEqual(handedOver, []);
  host.close();
  const again = fakeHost('kid-events-2');
  again.host.open('today');
  talkOf(again.host)!.eventsShown(events);
  again.agents[0].job.onTurnEnd(true);
  assert.deepEqual(again.handedOver, [events]);
  again.host.close();
});

test('the talk warmed up during a practice hears the result of the practice', () => {
  const { host, agents } = fakeHost('kid-warm');
  host.beginPractice({ startedAt: 'now', intro: () => 'Los', covers: 'Brüche', view: { results: [], stars: 0 } });
  const [practice, warm] = agents;
  assert.equal(practice.job.kind, 'practice');
  assert.match(warm.sent[0], /wait without saying anything/);
  warm.job.onTurnEnd(true);
  host.practice()!.finished({ summary: '', right: 3, total: 4 });
  assert.match(warm.sent.at(-1)!, /Practice finished \(Brüche\): 3 of 4 right/);
  assert.equal(agents.length, 2);
  host.close();
});

test('when the agent is missing, the kid sees the pause text, and a new talk starts only after a while', () => {
  const { host, agents, later } = fakeHost('kid-away');
  host.open('today');
  agents[0].job.onExit('not installed');
  host.kidSays('Hallo?', 'today');
  assert.equal(host.view().messages.at(-1)?.from, 'app');
  assert.equal(agents.length, 1);
  later(5 * 60_000);
  host.kidSays('Bist du wieder da?', 'today');
  assert.equal(agents.length, 2);
  host.close();
});

const USED_UP: AgentEvent = { type: 'error', kind: 'exhausted', message: 'limit', ended: false };

function switchingHost(kidId: string) {
  const [first, second] = [new FakeAgent(), new FakeAgent()];
  const { roster } = rosterOf(first, second);
  return { ...fakeHost(kidId, first, roster), next: second.sessions };
}

test('a talk changes its agent between two rounds: same talk, its history, the open message, events shown again', () => {
  const { host, agents, next, handedOver } = switchingHost('kid-switch');
  host.open('today');
  const talk = talkOf(host)!;
  talk.say('Hallo, heute üben wir Brüche.');
  agents[0].job.onTurnEnd(true);
  host.kidSays('Was ist ein Nenner?', 'today');
  talk.eventsShown([{ at: '2026-12-18T10:00:00.000Z', text: 'Kid added exam' }]);
  agents[0].job.onEvent(USED_UP);

  assert.equal(talkOf(host), talk);
  assert.equal(agents[0].cancelled, true);
  assert.deepEqual(next[0].job.appTools, agents[0].job.appTools);
  const [taken] = next[0].sent;
  assert.match(taken, /take over a running conversation/);
  assert.match(taken, /Do not greet the kid again/);
  assert.match(taken, /you: "Hallo, heute üben wir Brüche\."/);
  assert.match(taken, /\[kid\] Was ist ein Nenner\?$/);

  talk.say('Der Nenner steht unten.');
  next[0].job.onTurnEnd(true);
  assert.deepEqual(handedOver, [], 'only the first agent saw the events');
  assert.equal(host.view().status, 'waiting');
  assert.deepEqual(
    host.view().messages.map((m) => m.from),
    ['ibis', 'kid', 'ibis'],
  );
  host.close();
});

test('a talk whose first message fails on the quota starts anew with the next agent, without a history', () => {
  const { host, agents, next } = switchingHost('kid-switch-first');
  host.open('plan');
  agents[0].job.onEvent(USED_UP);
  assert.deepEqual(next[0].sent, agents[0].sent);
  host.close();
});

test('a practice changes its agent: results and the open task stay, and no solution is in the history', () => {
  const { host, agents, next } = switchingHost('kid-switch-practice');
  host.beginPractice({ startedAt: 'now', intro: () => 'Los', covers: 'Brüche', view: { results: [], stars: 0 } });
  const practice = host.practice()!;
  const task = {
    shownId: 's2',
    topic: 'Brüche',
    level: 2,
    kind: 'number' as const,
    question: ['1/2 + 1/4'],
    attempts: 1,
    state: 'retry' as const,
  };
  practice.show({ results: [true], stars: 1, mode: 'learn', task });
  agents[0].job.onTurnEnd(true);
  practice.tell('[app] The answer 2/6 is wrong.');
  agents[0].job.onEvent(USED_UP);

  assert.equal(host.practice(), practice);
  assert.equal(practice.isOpen, true);
  const taken = next.find((s) => s.job.kind === 'practice')!.sent[0];
  assert.match(taken, /"shownId":"s2"/);
  assert.match(taken, /"open":true/);
  assert.match(taken, /"rightOnFirstTry":\[true\]/);
  assert.match(taken, /Do not start the practice again/);
  assert.match(taken, /The answer 2\/6 is wrong\.$/);
  assert.doesNotMatch(taken, /solution/);
  assert.deepEqual(host.view().practice?.results, [true]);
  host.close();
});

test('without any agent left the kid sees the pause, not an error', () => {
  const { host, agents, next } = switchingHost('kid-switch-none');
  host.open('today');
  agents[0].job.onEvent(USED_UP);
  next[0].job.onEvent(USED_UP);
  assert.equal(host.view().status, 'off');
  host.kidSays('Hallo?', 'today');
  assert.equal(host.view().messages.at(-1)?.from, 'app');
  assert.deepEqual([agents.length, next.length], [1, 1]);
  host.close();
});

test('the next agent gets the whole time of a turn', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { host, agents, next } = switchingHost('kid-switch-time');
  host.open('today');
  t.mock.timers.tick(100_000);
  agents[0].job.onEvent(USED_UP);
  t.mock.timers.tick(100_000);
  assert.equal(next[0].stopped, false);
  t.mock.timers.tick(20_000);
  assert.equal(next[0].stopped, true);
  host.close();
});
