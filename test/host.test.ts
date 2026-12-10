// host.test.ts – The Ibis panel and its conversations, with a fake Claude (no Claude Code needed).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { ConversationJob } from '../src/main/infrastructure/claude/claude.ts';
import type { IbisView } from '../src/shared/views/ibis.ts';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-host-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const learning = {
  ...(await import('../src/main/infrastructure/events/eventFile.ts')),
  ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
  ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
  ...(await import('../src/main/infrastructure/system/ids.ts')),
};
const { IbisHost } = await import('../src/main/infrastructure/ibis/IbisHost.ts');
const transcript = await import('../src/main/infrastructure/ibis/transcript.ts');
await import('../src/main/presentation/compositionRoot.ts'); // plugs the mediator in (a practice saves through it)

const KID = 'kim-host';
await storage.writeKidFile(KID, 'profile.json', {
  id: KID,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '',
  goal: '',
  maxMinutes: 40,
  freeDays: [],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-01-01',
});
await storage.writeKidFile(KID, 'subjects.json', [
  { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: [], material: 0 },
]);

// A fake Claude: remembers what it was told, and the test decides when a turn ends.
type Fake = { job: ConversationJob; sent: string[]; stopped: boolean };
function setUp() {
  const fakes: Fake[] = [];
  const off: number[] = []; // each time the host asked why Claude did not answer
  const views: IbisView[] = [];
  const pages: string[] = [];
  const server = { add() {}, remove() {}, mcpConfig: () => ({}) };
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
  });
  return { host, fakes, views, pages, off, last: () => host.view() };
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
  host.open('plan'); // a second open does not greet again
  assert.equal(fakes.length, 1);
  host.close();
});

test('a new app start begins with an empty panel, even when the last start had messages', async () => {
  const first = setUp();
  first.host.open('today');
  first.host.kidSays('Hallo Ibis', 'today');
  assert.equal(first.last().messages.length, 1);
  first.host.close();
  await assert.rejects(fs.access(path.join(storage.kidFolder(KID), 'ibis-chat.json'))); // the chat is not saved
  const second = setUp(); // the app started again: a new host
  assert.deepEqual(second.last().messages, []);
  second.host.open('today');
  assert.match(second.fakes[0].sent[0], /ibis:companion/); // it greets again
  second.host.close();
});

type TalkLike = { note: (t: string) => Promise<string>; say: (t: string) => string };
const talkOf = (host: object) => (host as { talk: TalkLike | null }).talk!;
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
const settle = () => transcript.settled(KID); // every transcript write asked for so far is done

test('what is said in a talk is written down at once; closing the app keeps it for the next start', async () => {
  await transcript.toJournal(KID); // lines left by earlier tests (talks closed without a note)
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
  host.close(); // the app quits: nothing waits for Claude, the file stays
  await settle();
  assert.equal((await transcriptLines()).length, 2);
  assert.equal(await transcript.toJournal(KID), 1); // what the next app start does
  assert.match(
    (await learning.readJournal(KID)).at(-1)!.text,
    /Ibis: Heute ist Franz dran\. \| Kind: Morgen ist Prüfung$/,
  );
});

test('a note covers the talk so far: its lines go away, and the end adds nothing more', async () => {
  await transcript.toJournal(KID); // lines left by earlier tests (talks closed without a note)
  const { host, fakes } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  host.kidSays('Was ist heute dran?', 'today');
  await settle();
  const journalBefore = (await learning.readJournal(KID, 100)).length;
  await talkOf(host).note('Levin fragt nach heute.');
  assert.deepEqual(await transcriptLines(), []);
  fakes[0].job.onExit('gone'); // the talk ends
  await settle();
  assert.equal((await learning.readJournal(KID, 100)).length, journalBefore + 1); // only the note
});

test('a message typed while Ibis writes its note is not covered by it, so it stays', async () => {
  const { host, fakes } = setUp();
  await transcript.toJournal(KID); // lines left by earlier tests
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  host.kidSays('Erste Frage', 'today'); // this turn writes the note
  await new Promise((r) => setTimeout(r, 5));
  host.kidSays('Noch etwas', 'today'); // typed during that turn: Claude has not seen it
  await talkOf(host).note('Erste Frage beantwortet.');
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
  await talkOf(host).note('Erste Frage beantwortet.');
  f.job.onTurnEnd(true);
  host.kidSays('Und noch etwas', 'today'); // after the note
  f.job.onTurnEnd(true);
  await host.startPractice({ subjectId: 'fr' }); // the talk ends
  await new Promise((r) => setTimeout(r, 10));
  assert.match(f.sent.at(-1)!, /Write your note/);
  host.close();
  await transcript.toJournal(KID); // clean up for the next tests
});

test('while Claude is not there, what the kid writes reaches the next talk as an event', async () => {
  const { host, fakes } = setUp();
  await learning.takeEvents(KID); // events left by earlier tests
  host.open('today');
  fakes[0].job.onExit('not logged in'); // Claude fails to start: Ibis takes a break
  host.kidSays('Am Montag ist Prüfung', 'today');
  assert.equal(fakes.length, 1); // no new talk during the break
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
  assert.equal(host.appEvent('Kid added exam on 2026-12-04'), true); // Ibis got it at once
  fakes[0].job.onExit('crashed');
  await settle();
  assert.ok((await learning.takeEvents(KID)).map((e) => e.text).includes('Kid added exam on 2026-12-04'));
});

test('a talk that ends without a note (Claude gone) still reaches the journal', async () => {
  await transcript.toJournal(KID); // lines left by earlier tests (talks closed without a note)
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

test('a talk that is ending may not start a practice any more', async () => {
  const { host, fakes } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  const old = talkOf(host) as unknown as { startPractice: (i: object) => Promise<string> };
  await host.startPractice({ subjectId: 'fr' }); // the talk is retired, a practice runs
  await assert.rejects(old.startPractice({ subjectId: 'fr' }), /ended/);
  host.close();
});

test('events while Ibis is thinking wait for the end of the turn', () => {
  const { host, fakes } = setUp();
  host.open('today');
  assert.equal(host.appEvent('Kid added goal "Prüfung"'), true);
  assert.equal(fakes[0].sent.length, 1); // still busy with the greeting
  fakes[0].job.onTurnEnd(true);
  assert.equal(fakes[0].sent.length, 2);
  assert.match(fakes[0].sent[1], /^\[app\] Kid added goal/);
  host.close();
});

test('without a conversation, events go to events.jsonl', async () => {
  const { host } = setUp();
  await learning.takeEvents(KID); // events left by earlier tests (talks Ibis never answered)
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
  await host.startPractice({ subjectId: 'fr' });
  assert.equal(last().owner, 'practice');
  const practice = fakes.find((f) => f.sent[0]?.includes('ibis:practice-session'))!;
  const warm = fakes.find((f) => f.sent[0]?.includes('wait without saying anything'))!;
  assert.ok(practice && warm);
  assert.equal(host.appEvent('Kid added homework'), false); // written to events.jsonl, read by the next overview
  // the practice ends (without Claude: the kid stops)
  practice.job.onExit('gone');
  await host.practiceAct({ type: 'stop' });
  assert.equal(last().owner, 'talk');
  warm.job.onTurnEnd(true); // the prewarmed episode finishes its first turn, then gets the news
  assert.match(warm.sent.at(-1)!, /Practice finished: 0 of 0/);
  assert.match(warm.sent.at(-1)!, /get_overview again/);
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
  host.kidSays('Und jetzt?', 'today'); // a fresh episode starts
  assert.equal(fakes.length, 2);
  assert.match(fakes[1].sent[0], /A new conversation starts/);
  host.close();
});

test('without Claude, the panel says Ibis cannot answer, and the app is asked to find out why', () => {
  const { host, fakes, last, off } = setUp();
  host.open('today');
  fakes[0].job.onExit('Claude Code ist nicht installiert.');
  assert.equal(last().status, 'off');
  assert.equal(off.length, 1); // tools.ts checks Claude Code, the panel shows the reason
  host.kidSays('Hallo?', 'today');
  assert.equal(fakes.length, 1); // no new try right away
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
  assert.equal(fakes.length, 1); // nobody asked yet: no talk in the background
  assert.notEqual(last().status, 'off');
  host.open('plan'); // the panel on screen opens (IbisPanel does this when Claude becomes ready)
  assert.equal(fakes.length, 2); // a new talk, without waiting for the retry time
  assert.match(fakes[1].sent[0], /plan/i);
  host.close();
});

test('say with options shows buttons, and talk may not speak during a practice', async () => {
  const { host, fakes, last } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  // talk to the episode through its tool method, like the MCP tool would
  const ep = (host as unknown as { talk: { say: (t: string, o?: string[]) => string } }).talk;
  ep.say('Zusammen planen?', ['Zusammen planen', 'Mach du']);
  assert.deepEqual(last().messages.at(-1)?.options, ['Zusammen planen', 'Mach du']);
  assert.throws(() => ep.say('x', ['1', '2', '3', '4', '5']), /At most 4/);
  await host.startPractice({ subjectId: 'fr' });
  assert.throws(() => ep.say('Hallo'), /practising/);
  host.close();
});

test('during a practice, the prewarmed talk episode may not open pages', async () => {
  const { host, fakes, pages } = setUp();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  await host.startPractice({ subjectId: 'fr' });
  const warm = (host as unknown as { warm: { openPage: (p: string) => string } }).warm;
  assert.throws(() => warm.openPage('practice'), /practising/);
  assert.deepEqual(pages, []);
  host.close();
});
