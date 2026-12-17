import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentConversationJob } from '../abstractions/IAgentConversations.ts';
import type { IbisEvent } from '../abstractions/IIbisEvents.ts';
import type { ITranscript, TranscriptLine } from '../abstractions/ITranscript.ts';
import { type HostDeps, IbisHost, TALK_MAX_TURNS } from './IbisHost.ts';

type Agent = { job: AgentConversationJob; sent: string[]; stopped: boolean };

function fakeHost(kidId: string) {
  const agents: Agent[] = [];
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
    start: (job) => {
      const agent: Agent = { job, sent: [], stopped: false };
      agents.push(agent);
      return {
        send: (text) => agent.sent.push(text),
        stop: () => {
          agent.stopped = true;
        },
      };
    },
    push: () => {},
    openPage: () => {},
    server: { add: () => {}, remove: () => {}, mcpConfig: () => ({}) },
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
  host.beginPractice({ startedAt: 'now', intro: 'Los', covers: 'Brüche', view: { results: [], stars: 0 } });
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
