import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import type { ConversationJob } from '../src/main/infrastructure/claude/claude.ts';
import type { IbisView } from '../src/shared/views/ibis.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-host-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const learning = {
  ...(await import('../src/main/infrastructure/events/eventFile.ts')),
  ...(await import('./helpers/events.ts')),
  ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
  ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
  ...(await import('../src/main/infrastructure/system/ids.ts')),
};
const { IbisHost } = await import('../src/main/infrastructure/ibis/IbisHost.ts');
const { IbisServer } = await import('../src/main/infrastructure/ibis/IbisServer.ts');
const { WriteNoteCommand } = await import('../src/main/application/ibis/commands/WriteNote.ts');
const transcript = await import('../src/main/infrastructure/ibis/transcript.ts');
const ibis = await import('./helpers/ibis.ts');

const KID = 'kim-host';
const dropLeftoverLines = () => transcript.toJournal(KID);
const dropLeftoverEvents = () => learning.takeEvents(KID);
await storage.writeKidFile(KID, 'profile.json', {
  id: KID,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '',
  about: '',
  maxMinutes: 40,
  freeDays: [],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-01-01',
});
await storage.writeKidFile(KID, 'subjects.json', [
  { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', material: 0 },
]);

type Fake = { job: ConversationJob; sent: string[]; stopped: boolean };
function setUp(call?: () => { model: string; effort?: 'low' | 'medium' | 'high' }) {
  const fakes: Fake[] = [];
  const off: number[] = [];
  const views: IbisView[] = [];
  const pages: string[] = [];
  const handedOver: { at: string; text: string }[][] = [];
  const server = new IbisServer(() => {});
  const host = new IbisHost(KID, {
    start: (job) => {
      const f: Fake = { job, sent: [], stopped: false };
      fakes.push(f);
      return {
        send: (t) => f.sent.push(t),
        stop: () => {
          f.stopped = true;
        },
      };
    },
    push: (v) => views.push(v),
    openPage: (p) => pages.push(p),
    server,
    recheckClaude: () => off.push(Date.now()),
    handOver: async (events) => {
      handedOver.push(events);
    },
    call,
  });
  return { host, fakes, views, pages, off, handedOver, last: () => host.view() };
}

test('opening the app starts a talk episode that greets with the companion skill', () => {
  const { host, fakes, last } = setUp();
  host.open('plan');
  assert.equal(fakes.length, 1);
  assert.match(fakes[0].sent[0], /ibis:companion/);
  assert.match(fakes[0].sent[0], /page: plan/);
  assert.equal(fakes[0].job.allowed.includes('mcp__ibis'), true);
  assert.equal(last().owner, 'talk');
  assert.equal(last().status, 'starting');
  host.open('plan');
  assert.equal(fakes.length, 1);
  host.close();
});

test('a new app start begins with an empty panel, even when the last start had messages', async () => {
  const first = setUp();
  first.host.open('today');
  first.host.kidSays('Hallo Ibis', 'today');
  assert.equal(first.last().messages.length, 1);
  first.host.close();
  await assert.rejects(fs.access(path.join(storage.kidFolder(KID), 'ibis-chat.json')));
  const second = setUp();
  assert.deepEqual(second.last().messages, []);
  second.host.open('today');
  assert.match(second.fakes[0].sent[0], /ibis:companion/);
  second.host.close();
});

type TalkLike = { kidId: string; token: string; say: (t: string) => boolean; isCurrent: () => boolean };
const talkOf = (host: object) => (host as { talk: TalkLike | null }).talk!;
const note = (host: object, text: string) => ibis.tool(WriteNoteCommand, talkOf(host), { text });
const transcriptLines = async () => {
  try {
    return (await fs.readFile(transcript.transcriptFile(KID), 'utf8'))
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
};
const settle = () => transcript.settled(KID);

test('what is said in a talk is written down at once; closing the app keeps it for the next start', async () => {
  await dropLeftoverLines();
  const { host, fakes } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  talkOf(host).say('Heute ist Franz dran.');
  host.kidSays('Morgen ist Prüfung', 'today');
  await settle();
  assert.deepEqual(
    (await transcriptLines()).map((l) => [l.from, l.text]),
    [
      ['ibis', 'Heute ist Franz dran.'],
      ['kid', 'Morgen ist Prüfung'],
    ],
  );
  host.close();
  await settle();
  assert.equal((await transcriptLines()).length, 2);
  assert.equal(await transcript.toJournal(KID), 1);
  assert.match(
    (await learning.readJournal(KID)).at(-1)!.text,
    /Ibis: Heute ist Franz dran\. \| Kind: Morgen ist Prüfung$/,
  );
});

test('a note covers the talk so far: its lines go away, and the end adds nothing more', async () => {
  await dropLeftoverLines();
  const { host, fakes } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  host.kidSays('Was ist heute dran?', 'today');
  await settle();
  const journalBefore = (await learning.readJournal(KID, 100)).length;
  await note(host, 'Levin fragt nach heute.');
  assert.deepEqual(await transcriptLines(), []);
  fakes[0].job.onExit('gone');
  await settle();
  assert.equal((await learning.readJournal(KID, 100)).length, journalBefore + 1);
});

test('a message typed while Ibis writes its note is not covered by it, so it stays', async () => {
  const { host, fakes } = setUp();
  await dropLeftoverLines();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  host.kidSays('Erste Frage', 'today');
  await new Promise((r) => setTimeout(r, 5));
  host.kidSays('Noch etwas', 'today');
  await note(host, 'Erste Frage beantwortet.');
  await settle();
  assert.deepEqual(
    (await transcriptLines()).map((l) => l.text),
    ['Noch etwas'],
  );
  host.close();
});

test('after a note in the middle of a talk, new messages get a note again at the end', async () => {
  const { host, fakes } = setUp();
  host.open('today');
  const f = fakes[0];
  f.job.onTurnEnd(true);
  host.kidSays('Erste Frage', 'today');
  await note(host, 'Erste Frage beantwortet.');
  f.job.onTurnEnd(true);
  host.kidSays('Und noch etwas', 'today');
  f.job.onTurnEnd(true);
  await ibis.startPractice(KID, { subjectId: 'fr' });
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Write your note/);
  host.close();
  await dropLeftoverLines();
});

test('while Claude is not there, what the kid writes reaches the next talk as an event', async () => {
  const { host, fakes } = setUp();
  await dropLeftoverEvents();
  host.open('today');
  fakes[0].job.onExit('not logged in');
  host.kidSays('Am Montag ist Prüfung', 'today');
  assert.equal(fakes.length, 1);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(
    (await learning.takeEvents(KID)).map((e) => e.text),
    ['While Ibis was away, the kid wrote: Am Montag ist Prüfung'],
  );
  host.close();
});

test('an app event given straight to a talk is not lost when the talk ends without a note', async () => {
  const { host, fakes } = setUp();
  await transcript.toJournal(KID);
  await learning.takeEvents(KID);
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  assert.equal(host.appEvent('Kid added exam on 2026-12-04'), true);
  fakes[0].job.onExit('crashed');
  await settle();
  assert.ok((await learning.takeEvents(KID)).map((e) => e.text).includes('Kid added exam on 2026-12-04'));
});

test('a talk that ends without a note (Claude gone) still reaches the journal', async () => {
  await dropLeftoverLines();
  const { host, fakes } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  talkOf(host).say('Hallo Kim!');
  host.kidSays('Hilfst du mir mit Mathe?', 'today');
  fakes[0].job.onExit('Claude stopped');
  await settle();
  assert.deepEqual(await transcriptLines(), []);
  assert.match(
    (await learning.readJournal(KID)).at(-1)!.text,
    /^Talk ended without a note\..*Kind: Hilfst du mir mit Mathe\?$/,
  );
});

test('the events a talk got are handed over after a good turn, and not after a failed one', () => {
  const event = { at: '2026-12-07T09:00:00.000Z', text: 'Kid added homework' };
  const { host, fakes, handedOver } = setUp();
  host.open('today');
  const talk = (host as unknown as { talk: { eventsShown: (e: (typeof event)[]) => void } }).talk;
  talk.eventsShown([event]);
  fakes[0].job.onTurnEnd(true);
  assert.deepEqual(handedOver, [[event]]);
  fakes[0].job.onTurnEnd(true);
  assert.equal(handedOver.length, 1, 'events are handed over once');
  talk.eventsShown([event]);
  fakes[0].job.onTurnEnd(false, 'broken');
  assert.equal(handedOver.length, 1, 'a failed turn keeps the events for the next talk');
  host.close();
});

test('a talk that is ending may not start a practice any more', async () => {
  const { host, fakes } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  const old = talkOf(host);
  assert.equal(old.isCurrent(), true);
  await ibis.startPractice(KID, { subjectId: 'fr' });
  assert.equal(old.isCurrent(), false);
  host.close();
});

test('events while Ibis is thinking wait for the end of the turn', () => {
  const { host, fakes } = setUp();
  host.open('today');
  assert.equal(host.appEvent('Kid added goal "Prüfung"'), true);
  assert.equal(fakes[0].sent.length, 1);
  fakes[0].job.onTurnEnd(true);
  assert.equal(fakes[0].sent.length, 2);
  assert.match(fakes[0].sent[1], /^\[app\] Kid added goal/);
  host.close();
});

test('without a conversation, events go to events.jsonl', async () => {
  const { host } = setUp();
  await dropLeftoverEvents();
  learning.setEventSink((kid, text) => (kid === KID ? host.appEvent(text) : false));
  await learning.pushEvent(KID, 'Kid ticked off step');
  assert.deepEqual(
    (await learning.takeEvents(KID)).map((e) => e.text),
    ['Kid ticked off step'],
  );
  learning.setEventSink(null);
});

test('a practice owns the panel, a talk episode is prewarmed, and hears the result', async () => {
  const { host, fakes, last } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  await ibis.startPractice(KID, { subjectId: 'fr' });
  assert.equal(last().owner, 'practice');
  const practice = fakes.find((f) => f.sent[0]?.includes('ibis:practice-session'))!;
  const warm = fakes.find((f) => f.sent[0]?.includes('wait without saying anything'))!;
  assert.ok(practice && warm);
  assert.equal(host.appEvent('Kid added homework'), false);
  practice.job.onExit('gone');
  await ibis.act(KID, { type: 'stop' });
  assert.equal(last().owner, 'talk');
  warm.job.onTurnEnd(true);
  assert.match(warm.sent.at(-1)!, /Practice finished: 0 of 0/);
  assert.match(warm.sent.at(-1)!, /get_overview again/);
  host.close();
});

test('talk and practice get the model and the effort of the settings; a change counts for the next conversation', async () => {
  const settings: { model: string; effort?: 'low' | 'medium' | 'high' } = { model: 'opus', effort: 'low' };
  const { host, fakes } = setUp(() => ({ ...settings }));
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  settings.model = 'haiku';
  delete settings.effort;
  await ibis.startPractice(KID, { subjectId: 'fr' });
  const practice = fakes.find((f) => f.sent[0]?.includes('ibis:practice-session'))!;
  assert.deepEqual([fakes[0].job.model, fakes[0].job.effort], ['opus', 'low']);
  assert.deepEqual([practice.job.model, practice.job.effort], ['haiku', undefined]);
  practice.job.onExit('gone');
  await ibis.act(KID, { type: 'stop' });
  host.close();
});

test('a prewarmed talk keeps its events until it becomes the talk', async () => {
  const event = { at: '2026-12-07T10:00:00.000Z', text: 'Kid added homework' };
  const { host, fakes, handedOver } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  await ibis.startPractice(KID, { subjectId: 'fr' });
  const warmTalk = (host as unknown as { warm: { eventsShown: (e: (typeof event)[]) => void } }).warm;
  const warm = fakes.find((f) => f.sent[0]?.includes('wait without saying anything'))!;
  const practice = fakes.find((f) => f.sent[0]?.includes('ibis:practice-session'))!;
  warmTalk.eventsShown([event]);
  warm.job.onTurnEnd(true);
  assert.deepEqual(handedOver, [], 'a warm talk that may be thrown away hands nothing over');
  practice.job.onExit('gone');
  await ibis.act(KID, { type: 'stop' });
  warmTalk.eventsShown([event]);
  warm.job.onTurnEnd(true);
  assert.deepEqual(handedOver, [[event]], 'once it is the talk, a good turn hands the events over');
  host.close();
});

test('a long talk episode is retired after it wrote its note', async () => {
  const { host, fakes } = setUp();
  host.open('today');
  const f = fakes[0];
  for (let i = 0; i < 30; i++) {
    f.job.onTurnEnd(true);
    if (i < 29) host.kidSays('Hallo ' + i, 'today');
  }
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Write your note/);
  f.job.onTurnEnd(true);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(f.stopped, true);
  host.kidSays('Und jetzt?', 'today');
  assert.equal(fakes.length, 2);
  assert.match(fakes[1].sent[0], /A new conversation starts/);
  host.close();
});

test('without Claude, the panel says Ibis cannot answer, and the app is asked to find out why', () => {
  const { host, fakes, last, off } = setUp();
  host.open('today');
  fakes[0].job.onExit('Claude Code ist nicht installiert.');
  assert.equal(last().status, 'off');
  assert.equal(off.length, 1);
  host.kidSays('Hallo?', 'today');
  assert.equal(fakes.length, 1);
  assert.equal(last().messages.at(-1)?.from, 'app');
  assert.match(last().messages.at(-1)!.text, /nicht antworten/);
  host.close();
});

test('when Claude Code is ready again, Ibis may start at once, but only when its panel opens (the kid is there)', () => {
  const { host, fakes, last } = setUp();
  host.open('plan');
  fakes[0].job.onExit('Claude Code ist nicht installiert.');
  assert.equal(last().status, 'off');
  host.claudeBack();
  assert.equal(fakes.length, 1);
  assert.notEqual(last().status, 'off');
  host.open('plan');
  assert.equal(fakes.length, 2);
  assert.match(fakes[1].sent[0], /plan/i);
  host.close();
});

test('say with options shows buttons, and talk may not speak during a practice', async () => {
  const { host, fakes, last } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  // Why the cast: the test calls the episode the way the TalkSay command does.
  const ep = (host as unknown as { talk: { say: (t: string, o?: string[]) => boolean } }).talk;
  assert.equal(ep.say('Zusammen planen?', ['Zusammen planen', 'Mach du']), true);
  assert.deepEqual(last().messages.at(-1)?.options, ['Zusammen planen', 'Mach du']);
  await ibis.startPractice(KID, { subjectId: 'fr' });
  assert.equal(ep.say('Hallo'), false);
  host.close();
});

test('during a practice, the prewarmed talk episode may not open pages', async () => {
  const { host, fakes, pages } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  await ibis.startPractice(KID, { subjectId: 'fr' });
  const warm = (host as unknown as { warm: { openPage: (p: string) => boolean } }).warm;
  assert.equal(warm.openPage('practice'), false);
  assert.deepEqual(pages, []);
  host.close();
});
