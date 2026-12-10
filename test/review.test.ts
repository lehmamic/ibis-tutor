// review.test.ts – Cases found in the final review. Each one failed before its fix.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { ConversationJob } from '../src/main/infrastructure/claude/claude.ts';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-review-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const learning = {
  ...(await import('../src/main/infrastructure/events/eventFile.ts')),
  ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
  ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
  ...(await import('../src/main/infrastructure/system/ids.ts')),
};
const goals = await import('./helpers/goals.ts');
const { IbisHost } = await import('../src/main/infrastructure/ibis/IbisHost.ts');
const { addDays, today } = await import('../src/shared/contracts/dates.ts');

const KID = 'kim-review';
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
  { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 2, stumblingBlocks: [], material: 0 },
]);
await storage.writeKidFile(
  KID,
  'tasks.json',
  Array.from({ length: 6 }, (_, i) => ({
    id: 't-' + i,
    subject: 'ma',
    topic: 'Zahlen',
    level: 2,
    kind: 'number' as const,
    question: ['Was ist ', { big: String(i) }, '+1?'],
    solutions: [String(i + 1)],
    explain: '',
    hint: '',
  })),
);

// A fake Claude that behaves like the real one (claude.ts): after stop(), onExit is NOT called any more.
type Fake = { job: ConversationJob; sent: string[]; stopped: boolean };
function makeHost() {
  const fakes: Fake[] = [];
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
    push() {},
    openPage() {},
    server: { add() {}, remove() {}, mcpConfig: () => ({}) },
  });
  return { host, fakes };
}
const tick = () => new Promise((r) => setTimeout(r, 20));

test('C1: two calls at the same time give the same host', async () => {
  const { IbisSessions } = await import('../src/main/infrastructure/ibis/IbisSessions.ts');
  const registry = new IbisSessions(() => {}, {
    push() {},
    openPage() {},
    print: async () => Buffer.from(''),
    openFile() {},
    news() {},
    recheckClaude() {},
  });
  const [a, b] = await Promise.all([registry.host(KID), registry.host(KID)]);
  assert.equal(a, b);
  registry.stopAll();
});

test('C2: Claude not logged in (the first turn fails) → Ibis cannot answer', async () => {
  const { host, fakes } = makeHost();
  host.open('today');
  fakes[0].job.onTurnEnd(false, 'Invalid API key · Please run /login');
  await tick();
  assert.equal(host.view().status, 'off');
  host.kidSays('Hallo?', 'today');
  assert.equal(fakes.length, 1);
  assert.match(host.view().messages.at(-1)!.text, /nicht antworten/);
  host.close();
});

test('I1: events during a practice are not lost', async () => {
  const { host, fakes } = makeHost();
  host.open('today');
  fakes[0].job.onTurnEnd(true);
  await host.startPractice({ subjectId: 'ma' });
  await learning.takeEvents(KID);
  assert.equal(host.appEvent('Kid added homework'), false); // goes to events.jsonl
  host.close();
});

test('I2: starting a new practice saves the answers of the one before', async () => {
  const { host, fakes } = makeHost();
  await host.startPractice({ subjectId: 'ma' });
  const ep = (host as unknown as { practice: { showTask: (r: object) => Promise<object> } }).practice;
  await ep.showTask({ taskId: 't-1' });
  await host.practiceAct({ type: 'answer', text: '2' });
  fakes.find((f) => f.sent[0]?.includes('practice-session'))!.job.onExit('crashed');
  const before = (await storage.recentSessions(KID, 99)).length;
  await host.startPractice({ subjectId: 'ma' });
  assert.equal((await storage.recentSessions(KID, 99)).length, before + 1);
  host.close();
});

test('I3+I4: a check without usable answers fails, and the sheet can be given back again', async () => {
  const sheets = await import('./fakes/sheets.ts');
  const check = await import('./fakes/sheets.ts');
  const sheet = await sheets.createWorksheet(
    KID,
    { subject: 'ma', title: 'B', taskIds: ['t-0', 't-1', 't-2', 't-3'] },
    async () => Buffer.from(''),
  );
  assert.throws(() => check.mergeCheck(sheet, { code: sheet.code, items: [{ n: 9, read: '1' }] }), /keine Antworten/);
  const items = check.mergeCheck(sheet, { code: sheet.code, items: [{ n: 1, read: '1' }] });
  assert.deepEqual(
    items.map((i) => i.correct),
    [true, null, null, null],
  ); // missing numbers are unsure
  await check.checkFailed(KID, sheet.id, 'Das Foto passt nicht zu Blatt ' + sheet.code + '.');
  assert.equal((await learning.readWorksheet(KID, sheet.id))?.status, 'created');
  assert.match((await learning.takeEvents(KID)).at(-1)!.text, /could not be checked/);
});

test('I5: exam goals whose date is over are finished at start', async () => {
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-old',
      title: 'Alt',
      subject: 'ma',
      kind: 'exam',
      targetDate: addDays(today(), -2),
      topics: [],
      status: 'active',
      created: '2026-01-01',
    },
  ]);
  await goals.syncAppointments(KID);
  assert.equal((await storage.readKidFile(KID, 'goals.json', []))[0].status, 'done');
});

test('I6: the kid cannot correct material while Claude is still reading it', async () => {
  const material = await import('./fakes/material.ts');
  const entry = await storage.locked(storage.practiceLock(KID), () =>
    material.addEntryNow(KID, { source: 'text', text: 'Dezimalzahlen' }, 'job-500'),
  );
  await storage.writeJson(path.join(storage.kidFolder(KID), 'inbox', 'job-500.json'), {
    id: 'job-500',
    kind: 'material',
    materialId: entry.id,
    file: '',
    subjectId: '',
    subject: '',
    title: 'Dezimalzahlen',
    status: 'running',
    created: new Date().toISOString(),
  });
  await assert.rejects(material.correctMaterial(KID, entry.id, { subject: 'ma' }, false), /liest dieses Material noch/);
});

test('I7: the user interface never writes a file: every change goes through a checked function', async () => {
  const root = path.join(import.meta.dirname, '..');
  const preload = await fs.readFile(path.join(root, 'src/preload/index.ts'), 'utf8');
  const main = await fs.readFile(path.join(root, 'src/main/index.ts'), 'utf8');
  assert.ok(!/data:write/.test(preload) && !/data:write/.test(main), 'no channel to write a whole file');
  assert.ok(!/ibis\.write\(/.test(await fs.readFile(path.join(root, 'src/renderer/src/store.tsx'), 'utf8')));
});

test('an MCP tool finds only the running conversation of its token, and only for its own kid', async () => {
  const { IbisSessions } = await import('../src/main/infrastructure/ibis/IbisSessions.ts');
  const { IbisServer } = await import('../src/main/infrastructure/ibis/IbisServer.ts');
  const sessions = new IbisSessions(() => {}, {
    push() {},
    openPage() {},
    print: async () => Buffer.from(''),
    openFile() {},
    news() {},
    recheckClaude() {},
  });
  const server = new IbisServer(() => {});
  const talk = { kind: 'talk', kidId: KID, token: 'abc123' } as unknown as Parameters<typeof server.add>[0];
  server.add(talk);
  assert.equal(sessions.talk('abc123', KID), talk);
  assert.throws(() => sessions.talk('abc123', 'other-kid'), /This conversation has ended/);
  assert.throws(() => sessions.practice('abc123', KID), /This conversation has ended/);
  server.remove(talk);
  assert.throws(() => sessions.talk('abc123', KID), /This conversation has ended/);
});
