import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { CreateIbisWorksheetCommand } from '../src/main/application/ibis/commands/CreateIbisWorksheet.ts';
import { GetNextRoundQuery } from '../src/main/application/ibis/queries/GetNextRound.ts';
import type { Task } from '../src/shared/views/content.ts';
import { ibisWorld, KID as KID_IN_MEMORY } from './fakes/ibis.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-sheets-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const sheets = await import('./fakes/sheets.ts');
const { sheetHtml } = await import('../src/main/infrastructure/worksheets/worksheetHtml.ts');
const { worksheetView } = await import('../src/main/application/worksheets/worksheetView.ts');

const KID = 'kim-sheets';
const task = (i: number, over: Partial<Task> = {}): Task => ({
  id: 't-' + i,
  subject: 'ma',
  topic: i % 2 ? 'Nachbarzahlen' : 'Stellenwerte',
  level: 2,
  kind: 'number',
  question: ['Was kommt nach ', { big: String(i * 100 - 1) }, '?'],
  solutions: [String(i * 100)],
  explain: 'plus 1',
  hint: 'Zähl weiter',
  ...over,
});
const prints: string[] = [];
const print = async (html: string) => {
  prints.push(html);
  return Buffer.from('%PDF');
};

await storage.writeKidFile(KID, 'profile.json', {
  id: KID,
  nickname: 'Kimberly',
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
  { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', material: 0 },
]);
await storage.writeKidFile(
  KID,
  'tasks.json',
  Array.from({ length: 12 }, (_, i) => task(i + 1)),
);

const variantOf = (baseTaskId: string, number = '800') => ({
  baseTaskId,
  question: ['Was kommt nach ', { big: String(Number(number) - 1) }, '?'],
  solutions: [number],
  hint: '',
  explain: 'plus 1',
  check: { way: 'reverse' as const, result: number },
});

test('a worksheet needs 4 to 60 items, taken from the next round of its scope', async () => {
  for (const count of [3, 61])
    await assert.rejects(sheets.createWorksheet(KID, { subject: 'ma', title: 'Blatt', count }, print), /count/);
  const sheet = await sheets.createWorksheet(KID, { subject: 'ma', title: 'Blatt', count: 5 }, print);
  assert.deepEqual(
    sheet.tasks.map((t) => t.id),
    ['t-1', 't-2', 't-3', 't-4', 't-5'],
  );
  const test = await sheets.createWorksheet(KID, { subject: 'ma', title: 'Probe', test: true }, print);
  assert.equal(test.tasks.length, 12);
  await assert.rejects(
    sheets.createWorksheet(KID, { subject: 'ma', title: 'x', count: 4, variants: [variantOf('t-9')] }, print),
    /t-9 is not in it\. Call next_round/,
  );
});

test('a word on a sheet is printed like a task and counts for the word', async () => {
  await storage.writeKidFile(KID, 'words.json', [
    { id: 'w-9', subject: 'ma', question: 'die Summe', answer: 'la somme', source: '' } as never,
  ]);
  const sheet = await sheets.createWorksheet(KID, { subject: 'ma', title: 'Blatt', count: 4 }, print);
  assert.deepEqual([sheet.tasks[0].wordId, sheet.tasks.length], ['w-9', 4]);
  assert.ok(prints.at(-1)!.includes('die Summe'));
  await sheets.applyCheck(KID, sheet, {
    code: sheet.code,
    items: sheet.tasks.map((t, i) => ({ n: i + 1, read: i < 3 ? t.solutions[0] : '?', unsure: i === 3 })),
  });
  const ids = sheet.tasks.slice(1).map((t) => t.id);
  const states = await storage.readKidFile(KID, 'learning.json', {});
  assert.deepEqual(Object.keys(states).sort(), ['w-9', ids[0], ids[1]].sort());
  assert.equal(states['w-9'].streak, 1);
  assert.equal((await storage.recentSessions(KID))[0].tasks[0].wordId, 'w-9');
  await sheets.clarifyItem(KID, sheet.id, 4, false);
  const clarified = await storage.readKidFile(KID, 'learning.json', {});
  assert.deepEqual([clarified[ids[2]].streak, clarified[ids[2]].missed], [0, true]);
  assert.deepEqual(clarified['w-9'], states['w-9'], 'the other items stay as they were');
  await storage.writeKidFile(KID, 'words.json', []);
  await storage.writeKidFile(KID, 'learning.json', {});
});

test('a worksheet is saved with a code, printed without the name, and variants are checked', async () => {
  const sheet = await sheets.createWorksheet(
    KID,
    {
      subject: 'ma',
      title: 'Nachbarzahlen',
      count: 4,
      variants: [variantOf('t-1'), variantOf('t-1', '900')],
    },
    print,
  );
  assert.match(sheet.code, /^[A-HJ-NP-Z2-9]{3}$/);
  assert.deepEqual(
    sheet.tasks.map((t) => t.id),
    ['t-1~w1', 't-2', 't-3', 't-4', 't-1~w2'],
    'the first variant takes the place of its base, the next one is added',
  );
  assert.equal(
    (
      await storage.readJson<{ code: string } | null>(
        path.join(storage.kidFolder(KID), 'worksheets', sheet.id + '.json'),
        null,
      )
    )?.code,
    sheet.code,
  );
  await fs.access(path.join(storage.kidFolder(KID), 'worksheets', sheet.id + '.pdf'));
  const html = prints.at(-1)!;
  assert.ok(html.includes(sheet.code));
  assert.ok(!html.includes('Kimberly'));
  await assert.rejects(
    sheets.createWorksheet(
      KID,
      {
        subject: 'ma',
        title: 'x',
        count: 4,
        variants: [{ baseTaskId: 't-1', question: ['?'], solutions: [''], hint: '', explain: '' }],
      },
      print,
    ),
    /Invalid variant/,
  );
});

test('a sheet whose tasks (and their variants) all come from one topic is a sheet of that topic', async () => {
  const before = await storage.readKidFile(KID, 'tasks.json', []);
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-n', subject: 'ma', name: 'Nachbarzahlen', status: 'active', created: '2026-11-01' },
  ]);
  await storage.writeKidFile(
    KID,
    'tasks.json',
    before.map((t) => (['t-1', 't-3', 't-5', 't-7'].includes(t.id) ? { ...t, level: 1, topicId: 'tp-n' } : t)),
  );
  const one = await sheets.createWorksheet(
    KID,
    { subject: 'ma', title: 'x', count: 4, variants: [variantOf('t-1'), variantOf('t-3', '900')] },
    print,
  );
  assert.equal(one.topicId, 'tp-n');
  assert.equal(one.tasks[0].topicId, 'tp-n', "a variant keeps its base's topic");
  const mixed = await sheets.createWorksheet(KID, { subject: 'ma', title: 'x', count: 5, wholeSubject: true }, print);
  assert.equal(mixed.topicId, undefined, 'a task without that topic makes the sheet mixed');
  await storage.writeKidFile(KID, 'tasks.json', before);
  await storage.writeKidFile(KID, 'topics.json', []);
});

test('codes stay unique', async () => {
  const codes = new Set<string>();
  for (let i = 0; i < 50; i++)
    codes.add((await sheets.createWorksheet(KID, { subject: 'ma', title: 'B' + i, count: 4 }, print)).code);
  assert.equal(codes.size, 50);
});

test('a practice test sheet has no hints and shows the time', () => {
  const html = sheetHtml(
    worksheetView(
      { title: 'Probe', code: 'ABC', test: true, tasks: [task(1), task(2), task(3), task(4)] },
      { subjectName: 'Mathe', minutes: 20 },
    ),
  );
  assert.ok(!html.includes('Zähl weiter'));
  assert.ok(!html.includes('Wie sicher'));
  assert.match(html, /Ziel: 20 Min/);
  assert.match(html, /Probeprüfung/);
});

test('a task without a figure prints its crop from the sheet, and only a PNG data URL', () => {
  const html = (url: string) =>
    sheetHtml(
      worksheetView(
        { title: 'Blatt', code: 'ABC', test: false, tasks: [task(1, { original: 'job-1-0.png' })] },
        {
          subjectName: 'Mathe',
        },
      ),
      new Map([['t-1', url]]),
    );
  assert.match(html('data:image/png;base64,iVBORw0KGgo='), /<img class="graphic" alt="Abbildung aus dem Heft"/);
  assert.doesNotMatch(html('javascript:alert(1)'), /Abbildung aus dem Heft/);
});

test('without Ibis, a sheet for a plan step is the next round with its focus first', async () => {
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-1',
      subject: 'ma',
      date: '2026-12-01',
      minutes: 15,
      kind: 'worksheet',
      title: 'Blatt',
      focus: ['Stellenwerte'],
      status: 'open',
    },
  ]);
  const sheet = await sheets.fallbackWorksheet(KID, { stepId: 's-1' }, print);
  assert.equal(sheet.stepId, 's-1');
  assert.equal(sheet.tasks.length, 12, 'the focus never shortens the sheet, and a sheet holds two pages');
  assert.deepEqual(
    sheet.tasks.map((t) => t.topic),
    [...Array(6).fill('Stellenwerte'), ...Array(6).fill('Nachbarzahlen')],
    'the focus comes first',
  );
});

test('a free sheet for a goal without topics: mixed over the whole subject', async () => {
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-1',
      kind: 'exam',
      subject: 'ma',
      title: 'Zahlen bis 1000',
      targetDate: '2026-12-20',
      scope: { topicIds: [] },
      status: 'active',
      created: '2026-11-01',
    },
  ]);
  const mixed = await sheets.fallbackWorksheet(KID, { goalId: 'g-1' }, print);
  assert.equal(mixed.goalId, 'g-1');
  assert.equal(mixed.stepId, undefined);
  assert.equal(mixed.focus, undefined);
  assert.equal(mixed.title, 'Gemischt: Zahlen bis 1000');
  assert.equal(
    new Set(mixed.tasks.map((t) => t.topic)).size,
    2,
    'the free lines of a goal are notes: they do not narrow the sheet',
  );
  await assert.rejects(sheets.fallbackWorksheet(KID, { goalId: 'nope' }, print), /Unknown goal/);
});

test("a practice step can be done on paper: the sheet takes the step's focus", async () => {
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-p',
      goalId: 'g-1',
      subject: 'ma',
      date: '2026-12-02',
      minutes: 15,
      kind: 'practice',
      title: 'Nachbarzahlen üben',
      focus: ['Nachbarzahlen'],
      status: 'open',
    },
  ]);
  const sheet = await sheets.fallbackWorksheet(KID, { stepId: 's-p' }, print);
  assert.equal(sheet.stepId, 's-p');
  assert.equal(sheet.goalId, 'g-1');
  assert.equal(sheet.test, false);
  assert.deepEqual(sheet.focus, ['Nachbarzahlen']);
});

test("a step on a topic: its sheet takes only that topic's tasks, the whole subject only when the kid chooses it", async () => {
  const tasks = await storage.readKidFile(KID, 'tasks.json', []);
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-z', subject: 'ma', name: 'Zahlen', status: 'active', created: '2026-12-01' },
  ]);
  await storage.writeKidFile(
    KID,
    'tasks.json',
    tasks.map((t, i) => (i < 5 ? { ...t, topicId: 'tp-z' } : t)),
  );
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-z',
      subject: 'ma',
      date: '2026-12-02',
      minutes: 15,
      kind: 'worksheet',
      title: 'Zahlen',
      focus: [],
      topicId: 'tp-z',
      status: 'open',
    },
  ]);
  const sheet = await sheets.fallbackWorksheet(KID, { stepId: 's-z' }, print);
  assert.equal(sheet.topicId, 'tp-z');
  assert.deepEqual(sheet.tasks.map((t) => t.id).sort(), ['t-1', 't-2', 't-3', 't-4', 't-5']);
  await assert.rejects(
    sheets.createWorksheet(KID, { subject: 'ma', title: 'x', stepId: 's-z', variants: [variantOf('t-9')] }, print),
    /t-9 is not in it/,
  );
  assert.equal(
    (await sheets.createWorksheet(KID, { subject: 'ma', title: 'x', stepId: 's-z', count: 4 }, print)).topicId,
    'tp-z',
  );
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-z', subject: 'ma', name: 'Zahlen', status: 'active', created: '2026-12-01' },
    { id: 'tp-y', subject: 'ma', name: 'Andere', status: 'active', created: '2026-12-01' },
  ]);
  await assert.rejects(
    sheets.createWorksheet(KID, { subject: 'ma', title: 'x', stepId: 's-z', topicId: 'tp-y', count: 4 }, print),
    /Step s-z practises the topics \[tp-z\], not tp-y/,
  );
  await assert.rejects(
    sheets.createWorksheet(KID, { subject: 'ma', title: 'x', topicId: 'tp-nope', count: 4 }, print),
    /Unknown topic tp-nope for subject ma/,
  );
  await storage.writeKidFile(
    KID,
    'tasks.json',
    tasks.map((t, i) => (i < 2 ? { ...t, topicId: 'tp-z' } : t)),
  );
  await assert.rejects(
    sheets.fallbackWorksheet(KID, { stepId: 's-z' }, print),
    /Zu «Zahlen» gibt es noch zu wenig Aufgaben/,
  );
  const wide = await sheets.fallbackWorksheet(KID, { stepId: 's-z', wholeSubject: true }, print);
  assert.equal(wide.stepId, 's-z');
  assert.ok(wide.tasks.some((t) => t.topicId !== 'tp-z'));
  await storage.writeKidFile(
    KID,
    'tasks.json',
    tasks.map((t, i) => (i < 5 ? { ...t, topicId: 'tp-z' } : t)),
  );
  const free = await sheets.fallbackWorksheet(KID, { goalId: 'g-1', topicId: 'tp-z' }, print);
  assert.equal(free.goalId, 'g-1');
  assert.equal(free.topicId, 'tp-z');
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-zy',
      kind: 'topic',
      subject: 'ma',
      title: 'Zwei',
      scope: { topicIds: ['tp-z', 'tp-y'] },
      status: 'active',
      created: '2026-11-01',
    },
  ]);
  await storage.writeKidFile(
    KID,
    'tasks.json',
    tasks.map((t, i) => ({ ...t, topicId: i < 5 ? 'tp-z' : 'tp-y' })),
  );
  await assert.rejects(
    sheets.createWorksheet(
      KID,
      { subject: 'ma', title: 'x', goalId: 'g-zy', topicId: 'tp-z', variants: [variantOf('t-9')] },
      print,
    ),
    /t-9 is not in it/,
  );
  assert.equal(
    (await sheets.createWorksheet(KID, { subject: 'ma', title: 'x', goalId: 'g-zy', topicId: 'tp-z', count: 4 }, print))
      .topicId,
    'tp-z',
  );
  await storage.writeKidFile(
    KID,
    'tasks.json',
    tasks.map((t, i) => (i < 5 ? { ...t, topicId: 'tp-z' } : t)),
  );
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-t',
      kind: 'topic',
      subject: 'ma',
      title: 'Andere',
      scope: { topicIds: ['tp-y'] },
      status: 'active',
      created: '2026-11-01',
    },
  ]);
  await assert.rejects(
    sheets.fallbackWorksheet(KID, { goalId: 'g-t', topicId: 'tp-z' }, print),
    /gehört nicht zu diesem Ziel/,
  );
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-1',
      kind: 'exam',
      subject: 'ma',
      title: 'Zahlen bis 1000',
      targetDate: '2026-12-20',
      scope: { topicIds: [] },
      status: 'active',
      created: '2026-11-01',
    },
  ]);
  await storage.writeKidFile(KID, 'tasks.json', tasks);
  await storage.writeKidFile(KID, 'topics.json', []);
});

const check = await import('./fakes/sheets.ts');
const jobs = await import('./fakes/jobs.ts');

async function sheetWithTasks() {
  await storage.writeKidFile(KID, 'tasks.json', [
    task(1, { level: 1 }),
    task(2, { level: 1 }),
    {
      id: 'w-1',
      subject: 'ma',
      topic: 'Wörter',
      level: 1,
      kind: 'word',
      question: ['Schwester'],
      solutions: ['la sœur'],
      explain: '',
      hint: '',
    },
    {
      id: 'c-1',
      subject: 'ma',
      topic: 'Wahl',
      level: 1,
      kind: 'choice',
      question: ['Welche?'],
      choices: ['mon', 'ma', 'mes'],
      solutions: ['mes'],
      explain: '',
      hint: '',
    },
    ...Array.from({ length: 10 }, (_, i) => task(i + 3)),
  ]);
  await storage.writeKidFile(KID, 'learning.json', {});
  return sheets.createWorksheet(KID, { subject: 'ma', title: 'Zurück', count: 4 }, print);
}

test('mergeCheck uses the stored solutions and ignores numbers that do not exist', async () => {
  const sheet = await sheetWithTasks();
  const items = check.mergeCheck(sheet, {
    code: sheet.code.toLowerCase(),
    items: [
      { n: 0, read: 'x' },
      { n: 1, read: '100' },
      { n: 2, read: '2,00' },
      { n: 3, read: 'la soeur' },
      { n: 4, read: 'ma', unsure: true },
      { n: 9, read: '1' },
    ],
  });
  assert.deepEqual(
    items.map((i) => i.n),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    items.map((i) => i.correct),
    [true, false, true, null],
  );
  assert.throws(() => check.mergeCheck(sheet, { code: 'ZZZ', items: [] }), /passt nicht zu Blatt/);
  assert.equal(check.mergeCheck(sheet, { code: sheet.code, items: [{ n: 1, read: '' }] })[0].correct, false);
});

test('the task sheet, the solution sheet and the photo check show the answers of a choice task in one order', async () => {
  const { readScan } = await import('../src/main/infrastructure/worksheets/worksheetCheck.ts');
  const sheet = await sheetWithTasks();
  const order = sheet.tasks[3].choices!;
  assert.deepEqual([...order].sort(), ['ma', 'mes', 'mon']);
  const [html, solutions] = prints.slice(-2);
  assert.ok(html.includes(`<div class="choices">${order.map((c) => `<span>${c}</span>`).join('')}</div>`));
  assert.match(solutions, /<li><b>4\.<\/b> mes<\/li>/);
  assert.doesNotMatch(html, /<li><b>4\.<\/b> mes<\/li>/);
  sheet.scans = [sheet.id + '-scan.jpg', sheet.id + '-scan-2.jpg'];
  await fs.mkdir(path.join(storage.kidFolder(KID), 'worksheets'), { recursive: true });
  for (const scan of sheet.scans) await fs.writeFile(path.join(storage.kidFolder(KID), 'worksheets', scan), 'jpg');
  const { GetWorksheetCheckPromptQueryHandler } =
    await import('../src/main/application/worksheets/queries/GetWorksheetCheckPrompt.ts');
  const toRead = await new GetWorksheetCheckPromptQueryHandler({
    jobs: { read: async () => ({ worksheetId: sheet.id }) },
    worksheets: { read: async () => sheet },
  } as never).handle({ kidId: KID, jobId: 'job-1' });
  assert.equal(toRead.checked, false);
  if (toRead.checked) return;
  let prompt = '';
  let timeLimitMs = 0;
  const { FakeAgent } = await import('./fakes/FakeAgent.ts');
  await readScan(
    KID,
    toRead,
    new FakeAgent((task) => {
      prompt = task.prompt;
      timeLimitMs = task.timeLimitMs ?? 0;
      return { ok: true, text: '{}' };
    }),
  );
  const { materialTime } = await import('../src/main/infrastructure/jobs/pdfPages.ts');
  assert.equal(timeLimitMs, materialTime(2), 'every page gets its time');
  assert.ok(materialTime(2) > materialTime(1));
  assert.deepEqual(JSON.parse(prompt).tasks[3].choices, order);
  assert.deepEqual(
    JSON.parse(prompt).files,
    sheet.scans.map((scan) => 'worksheets/' + scan),
    'every page is read',
  );
  const pdf = sheet.id + '-scan.pdf';
  await fs.writeFile(
    path.join(storage.kidFolder(KID), 'worksheets', pdf),
    '%PDF-1.4\n1 0 obj << /Type /Pages /Count 3 >> endobj\n',
    'latin1',
  );
  await readScan(
    KID,
    { ...toRead, scans: [pdf, sheet.scans[1]] },
    new FakeAgent((task) => {
      timeLimitMs = task.timeLimitMs ?? 0;
      return { ok: true, text: '{}' };
    }),
  );
  assert.equal(timeLimitMs, materialTime(4), 'a scanned PDF counts its pages');
});

test('a checked sheet counts like a practice, without the unsure items, and ticks off its step', async () => {
  const sheet = await sheetWithTasks();
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-ws',
      subject: 'ma',
      date: '2026-12-01',
      minutes: 15,
      kind: 'worksheet',
      title: 'Blatt',
      focus: [],
      status: 'open',
    },
  ]);
  sheet.stepId = 's-ws';
  await check.applyCheck(KID, sheet, {
    code: sheet.code,
    items: [
      { n: 1, read: '100' },
      { n: 2, read: '7' },
      { n: 3, read: '?', unsure: true },
      { n: 4, read: 'mes' },
    ],
  });
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, 'worksheet');
  assert.equal(saved.worksheetId, sheet.id);
  assert.equal(saved.total, 3);
  assert.equal(saved.correct, 2);
  const step = (await storage.readKidFile(KID, 'plan.json', []))[0];
  assert.equal(step.status, 'done');
  assert.deepEqual([step.result?.right, step.result?.total], [2, 3]);
  await check.clarifyItem(KID, sheet.id, 3, true);
  const [after] = await storage.recentSessions(KID);
  assert.equal(after.total, 4);
  assert.equal(after.correct, 3);
  await assert.rejects(check.clarifyItem(KID, sheet.id, 1, false), /not unsure/);
});

test('a check that was interrupted is started again at the next start', async () => {
  const sheet = await sheetWithTasks();
  sheet.status = 'returned';
  sheet.scans = [sheet.id + '-scan.jpg'];
  const { writeWorksheet } = await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts');
  await writeWorksheet(KID, sheet);
  await storage.writeJson(path.join(storage.kidFolder(KID), 'inbox', 'job-77.json'), {
    id: 'job-77',
    kind: 'worksheet-check',
    worksheetId: sheet.id,
    file: sheet.scans[0],
    subjectId: 'ma',
    subject: 'Mathe',
    title: 'Blatt ' + sheet.code,
    status: 'running',
    created: new Date().toISOString(),
  });
  assert.ok((await jobs.resumeJobs(() => {})) >= 1);
  // Why: waits for the job, not a fixed time: the CI machine can be slow.
  for (let i = 0; i < 100 && (await jobs.inbox(KID)).find((j) => j.id === 'job-77')?.status === 'running'; i++)
    await new Promise((r) => setTimeout(r, 20));
  const job = (await jobs.inbox(KID)).find((j) => j.id === 'job-77')!;
  assert.equal(job.status, 'failed');
  assert.match(job.error!, /Foto/);
});

test('stepForSheet: a free sheet does the next open step whose scope holds all its tasks, the narrowest first', () => {
  type Step = import('../src/shared/views/goals.ts').PlanStep;
  const step = (id: string, over: Partial<Step> = {}) =>
    ({
      id,
      goalId: 'g-1',
      subject: 'ma',
      date: '2026-12-05',
      minutes: 15,
      kind: 'practice',
      title: id,
      focus: [],
      status: 'open',
      ...over,
    }) as Step;
  const topics = [
    { id: 'tp-z', subject: 'ma', name: 'Runden', status: 'active' as const, created: '2026-11-01' },
    {
      id: 'tp-old',
      subject: 'ma',
      name: 'Runden alt',
      status: 'active' as const,
      created: '2026-11-01',
      mergedInto: 'tp-z',
    },
    { id: 'tp-y', subject: 'ma', name: 'Brüche', status: 'active' as const, created: '2026-11-01' },
  ];
  const goals = [
    {
      id: 'g-1',
      kind: 'exam' as const,
      subject: 'ma',
      title: 'x',
      scope: { topicIds: ['tp-z', 'tp-y'] },
      status: 'active' as const,
      created: '',
    },
  ];
  const of = (...ids: (string | undefined)[]) => ids.map((id, i) => ({ ...task(i + 1), topicId: id }));
  const sheet = (tasks: Task[], over = {}) =>
    ({
      id: 'ws-a',
      code: 'AAA',
      subject: 'ma',
      goalId: 'g-1',
      title: 'x',
      test: false,
      tasks,
      created: '',
      status: 'checked',
      ...over,
    }) as import('../src/shared/views/worksheets.ts').WorksheetRecord;
  const plan = [
    step('mixed', { kind: 'review', date: '2026-12-01' }),
    step('z-late', { topicId: 'tp-z', date: '2026-12-09' }),
    step('z-early', { topicId: 'tp-z', date: '2026-12-03' }),
    step('y', { topicId: 'tp-y', date: '2026-11-20' }),
    step('done', { topicId: 'tp-z', date: '2026-11-20', status: 'done' }),
    step('test', { kind: 'practiceTest', date: '2026-11-21' }),
    step('otherGoal', { goalId: 'g-2', topicId: 'tp-z', date: '2026-11-22' }),
  ];
  const onZ = sheet(of('tp-z', 'tp-z', 'tp-old', 'tp-z'));
  assert.equal(
    check.stepForSheet(onZ, plan, [], { topics, goals, tasks: [] })?.id,
    'z-early',
    'the narrowest scope first, then the earliest date; merged ids lead on',
  );
  assert.equal(
    check.stepForSheet(onZ, plan, [sheet([], { id: 'ws-b', stepId: 'z-early' })], { topics, goals, tasks: [] })?.id,
    'z-late',
    'a step with its own sheet is taken',
  );
  assert.equal(
    check.stepForSheet(sheet(of('tp-z', 'tp-y', 'tp-z', 'tp-y')), plan, [], { topics, goals, tasks: [] })?.id,
    'mixed',
    'a sheet over two topics does the step over both',
  );
  assert.equal(
    check.stepForSheet(sheet(of('tp-z', undefined, 'tp-z', 'tp-z')), plan, [], { topics, goals, tasks: [] }),
    undefined,
    'a task outside every scope: no step',
  );
  assert.equal(
    check.stepForSheet(sheet(of('tp-z', 'tp-z', 'tp-z', 'tp-z'), { test: true }), plan, [], {
      topics,
      goals,
      tasks: [],
    })?.id,
    'test',
  );
  const wide = [{ ...goals[0], scope: { topicIds: [] } }];
  assert.equal(
    check.stepForSheet(sheet(of(undefined, 'tp-y', 'tp-z', undefined)), [step('all')], [], {
      topics,
      goals: wide,
      tasks: [],
    })?.id,
    'all',
  );
  assert.equal(
    check.stepForSheet(
      onZ,
      [step('all', { date: '2026-11-01' }), step('z', { topicId: 'tp-z', date: '2026-12-20' })],
      [],
      { topics, goals: wide, tasks: [] },
    )?.id,
    'z',
  );
  const fromTopicPage = sheet(of('tp-z', 'tp-z', 'tp-z', 'tp-z'), { goalId: undefined });
  assert.equal(check.stepForSheet(fromTopicPage, [step('all')], [], { topics, goals: wide, tasks: [] }), undefined);
  assert.equal(check.stepForSheet(onZ, [step('all')], [], { topics, goals: wide, tasks: [] })?.id, 'all');
});

test('stepForSheet: a sheet with tasks outside the resolved limit of a goal does not tick off its step', () => {
  type Step = import('../src/shared/views/goals.ts').PlanStep;
  const topics = [{ id: 'tp-u2', subject: 'fr', name: 'Unité 2', status: 'active' as const, created: '' }];
  const limited = (materialIds: string[]) => [
    {
      id: 'g-voci',
      kind: 'exam' as const,
      subject: 'fr',
      title: 'Voci-Test',
      scope: { topicIds: ['tp-u2'], limit: { text: 'nur S. 72', kinds: ['tasks' as const], materialIds } },
      status: 'active' as const,
      created: '',
    },
  ];
  const step = {
    id: 'voci',
    goalId: 'g-voci',
    subject: 'fr',
    date: '2026-12-05',
    minutes: 15,
    kind: 'practice',
    title: 'Voci',
    focus: [],
    status: 'open',
  } as Step;
  const tasks = [1, 2, 3, 4].map((i) => ({ ...task(i), subject: 'fr', topicId: 'tp-u2', materialId: 'm-grammar' }));
  const sheet = {
    id: 'ws-free',
    code: 'FRE',
    subject: 'fr',
    title: 'Grammatik',
    test: false,
    tasks,
    created: '',
    status: 'checked',
  } as import('../src/shared/views/worksheets.ts').WorksheetRecord;
  assert.equal(check.stepForSheet(sheet, [step], [], { topics, goals: limited(['m-72']), tasks }), undefined);
  assert.equal(check.stepForSheet(sheet, [step], [], { topics, goals: limited(['m-grammar']), tasks })?.id, 'voci');
});

test('stepForSheet reads the topics its tasks have now: material moved after printing takes the sheet along', () => {
  type Step = import('../src/shared/views/goals.ts').PlanStep;
  const topics = [
    { id: 'tp-a', subject: 'ma', name: 'A', status: 'active' as const, created: '' },
    { id: 'tp-b', subject: 'ma', name: 'B', status: 'active' as const, created: '' },
  ];
  const goals = [
    {
      id: 'g-b',
      kind: 'topic' as const,
      subject: 'ma',
      title: 'B',
      scope: { topicIds: ['tp-b'] },
      status: 'active' as const,
      created: '',
    },
  ];
  const step = {
    id: 's-b',
    goalId: 'g-b',
    subject: 'ma',
    date: '2026-12-05',
    minutes: 15,
    kind: 'practice',
    title: 'B',
    focus: [],
    status: 'open',
  } as Step;
  const printed = [1, 2, 3, 4].map((i) => ({ ...task(i), topicId: 'tp-a' }));
  const sheet = {
    id: 'ws-m',
    code: 'MMM',
    subject: 'ma',
    title: 'x',
    test: false,
    tasks: printed,
    created: '',
    status: 'checked',
  } as import('../src/shared/views/worksheets.ts').WorksheetRecord;
  assert.equal(
    check.stepForSheet(sheet, [step], [], { topics, goals, tasks: printed }),
    undefined,
    'on A: not a step on B',
  );
  const moved = printed.map((t) => ({ ...t, topicId: 'tp-b' }));
  assert.equal(check.stepForSheet(sheet, [step], [], { topics, goals, tasks: moved })?.id, 's-b');
});

test('a free sheet that comes back checked ticks off the matching step', async () => {
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-free',
      goalId: 'g-1',
      subject: 'ma',
      date: '2026-12-04',
      minutes: 15,
      kind: 'practice',
      title: 'Nachbarzahlen',
      focus: ['Nachbarzahlen'],
      status: 'open',
    },
  ]);
  const sheet = await sheets.fallbackWorksheet(KID, { goalId: 'g-1' }, print);
  await check.applyCheck(KID, sheet, {
    code: sheet.code,
    items: sheet.tasks.map((t, i) => ({ n: i + 1, read: i ? t.solutions[0] : '0' })),
  });
  const step = (await storage.readKidFile(KID, 'plan.json', []))[0];
  assert.equal(step.status, 'done');
  assert.equal(step.result?.worksheetId, sheet.id);
  assert.equal(step.result?.right, sheet.tasks.length - 1);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.stepId, 's-free');
  assert.equal(saved.goalId, 'g-1');
  assert.equal(saved.tasks.filter((t) => !t.correct).length, 1);
  const { readWorksheet } = await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts');
  assert.equal((await readWorksheet(KID, sheet.id))?.stepId, 's-free');
});

test('a goal with topics: its mixed sheet and the practice of its mixed steps stay inside them', async () => {
  const tasks = await storage.readKidFile(KID, 'tasks.json', []);
  const topicsFile = [
    { id: 'tp-z', subject: 'ma', name: 'Zahlen', status: 'active' as const, created: '2026-12-01' },
    { id: 'tp-y', subject: 'ma', name: 'Andere', status: 'active' as const, created: '2026-12-01' },
  ];
  await storage.writeKidFile(KID, 'topics.json', topicsFile);
  await storage.writeKidFile(
    KID,
    'tasks.json',
    tasks.map((t, i) => ({ ...t, topicId: i < 6 ? 'tp-z' : 'tp-y' })),
  );
  const goals = await storage.readKidFile(KID, 'goals.json', []);
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-z',
      subject: 'ma',
      kind: 'topic',
      title: 'Zahlen',
      scope: { topicIds: ['tp-z'] },
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  const step = {
    id: 's-gz',
    goalId: 'g-z',
    subject: 'ma',
    date: '2026-12-02',
    minutes: 15,
    kind: 'practice' as const,
    title: 'Zahlen',
    focus: [],
    topicId: 'tp-z',
    status: 'open' as const,
  };
  await storage.writeKidFile(KID, 'plan.json', [step]);

  const mixed = await sheets.fallbackWorksheet(KID, { goalId: 'g-z' }, print);
  assert.ok(mixed.tasks.every((t) => t.topicId === 'tp-z'));
  assert.equal(mixed.topicId, 'tp-z');
  assert.equal(
    check.stepForSheet(mixed, [step], [mixed], {
      topics: topicsFile,
      goals: await storage.readKidFile(KID, 'goals.json', []),
      tasks: await storage.readKidFile(KID, 'tasks.json', []),
    })?.id,
    's-gz',
  );
  await assert.rejects(
    sheets.createWorksheet(KID, { subject: 'ma', title: 'x', goalId: 'g-z', variants: [variantOf('t-12')] }, print),
    /t-12 is not in it/,
  );

  const { practiceScope } = await import('./fakes/kidTopics.ts');
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-z',
      subject: 'ma',
      kind: 'topic',
      title: 'Zahlen',
      scope: { topicIds: ['tp-z', 'tp-y'] },
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  await storage.writeKidFile(KID, 'plan.json', [step, { ...step, id: 's-mixed', topicId: undefined }]);
  assert.deepEqual(await practiceScope(KID, 'ma', { stepId: 's-mixed' }), {
    topicIds: ['tp-z', 'tp-y'],
    listening: false,
  });
  assert.deepEqual(await practiceScope(KID, 'ma', { stepId: 's-gz' }), { topicIds: ['tp-z'], listening: false });
  await storage.writeKidFile(KID, 'goals.json', goals);
  await storage.writeKidFile(KID, 'tasks.json', tasks);
  await storage.writeKidFile(KID, 'plan.json', []);
});

test('a sheet holds the same items in the same order as next_round for the same step, goal, topic and whole subject', async () => {
  const w = ibisWorld();
  const item = (n: number): Task =>
    task(n, {
      subject: 'fr',
      level: 1 + (n % 3),
      topicId: n % 2 ? 'tp-a' : 'tp-b',
      ...(n % 4 < 2 ? { materialId: 'm-1' } : {}),
    });
  const tasks = Array.from({ length: 24 }, (_, i) => item(i + 1));
  w.record.content = { ...w.record.content, tasks: tasks as never, words: [] };
  w.content.repository.tasks = tasks;
  const { goals, plan } = w.goals.of(KID_IN_MEMORY);
  goals[0].scope = { topicIds: ['tp-a', 'tp-b'], limit: { text: 'nur Blatt 1', materialIds: ['m-1'] } };
  plan[0].focus = ['Stellenwerte'];
  const itemsOf = async (ask: { stepId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }) => {
    const round = await w
      .as('ibis')
      .send(GetNextRoundQuery, { kidId: KID_IN_MEMORY, subjectId: 'fr', limit: 5, ...ask });
    const made = await w.tool(CreateIbisWorksheetCommand, { subject: 'fr', count: 5, ...ask });
    return {
      round: round.items.map((i) => ('taskId' in i ? i.taskId : i.wordId)),
      sheet: w.worksheets.files.get(made.id)!.tasks.map((t) => t.id),
    };
  };
  for (const ask of [
    {},
    { stepId: 's-1' },
    { goalId: 'g-1' },
    { topicId: 'tp-a' },
    { goalId: 'g-1', topicId: 'tp-a' },
    { stepId: 's-1', topicId: 'tp-a' },
  ]) {
    const { round, sheet } = await itemsOf(ask);
    assert.equal(round.length, 5);
    assert.deepEqual(sheet, round, JSON.stringify(ask));
  }
  const limited = await itemsOf({ goalId: 'g-1', topicId: 'tp-a' });
  const allowed = tasks.filter((t) => t.topicId === 'tp-a' && t.materialId === 'm-1').map((t) => t.id);
  assert.ok(limited.round.every((id) => allowed.includes(id)));

  plan[0].topicId = 'tp-a';
  plan[0].focus = ['Anderswo'];
  for (const t of tasks.filter((t) => t.topicId === 'tp-b').slice(0, 4)) t.topic = 'Anderswo';
  const whole = await itemsOf({ stepId: 's-1', wholeSubject: true });
  const elsewhere = tasks.filter((t) => t.topic === 'Anderswo').map((t) => t.id);
  assert.deepEqual(whole.round.slice(0, 4).sort(), elsewhere.sort());
  assert.deepEqual(whole.sheet, whole.round);
});
