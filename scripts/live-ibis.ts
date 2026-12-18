import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-live-'));
process.env.IBIS_HOME = home;
process.env.IBIS_CLAUDE_LOG = path.join(home, 'claude.log');
const repo = path.resolve(import.meta.dirname, '..');
const storage = await import(repo + '/src/main/infrastructure/persistence/storage.ts');
const { installSkillStore } = await import(repo + '/src/main/infrastructure/agents/skillStore.ts');
const { AddGoalCommand } = await import(repo + '/src/main/application/goals/commands/AddGoal.ts');
const { ibisTools, mediatorFor } = await import(repo + '/src/main/presentation/compositionRoot.ts');
const { inbox } = await import(repo + '/src/main/infrastructure/jobs/JsonJobRepository.ts');
const { StartIbisPracticeCommand } = await import(repo + '/src/main/application/ibis/commands/StartIbisPractice.ts');
const { ActInPracticeCommand } = await import(repo + '/src/main/application/ibis/commands/ActInPractice.ts');
const { UploadHomeworkCommand } = await import(repo + '/src/main/application/material/commands/UploadHomework.ts');
const { ReturnWorksheetCommand } = await import(repo + '/src/main/application/worksheets/commands/ReturnWorksheet.ts');
const learning = {
  ...(await import(repo + '/src/main/infrastructure/events/eventFile.ts')),
  ...(await import(repo + '/src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
};
const { sheetHtml } = await import(repo + '/src/main/infrastructure/worksheets/worksheetHtml.ts');
const { worksheetView } = await import(repo + '/src/main/application/worksheets/worksheetView.ts');
const { addDays, today } = await import(repo + '/src/shared/contracts/dates.ts');
const { ClaudeAgent } = await import(repo + '/src/main/infrastructure/agents/claude/ClaudeAgent.ts');
const { agentWording } = await import(repo + '/src/main/infrastructure/agents/shared/agentWording.ts');
const { JsonlEventLog } = await import(repo + '/src/main/infrastructure/events/JsonlEventLog.ts');
const { FileJournal } = await import(repo + '/src/main/infrastructure/ibis/FileJournal.ts');
const { fileTranscript } = await import(repo + '/src/main/infrastructure/ibis/FileTranscript.ts');
const { episodeKeys } = await import(repo + '/src/main/infrastructure/system/episodeKeys.ts');
const { systemStopwatch } = await import(repo + '/src/main/infrastructure/system/SystemClock.ts');
const { appLogger } = await import(repo + '/src/main/infrastructure/system/SwitchableLogger.ts');
const { ibisEventText } = await import(repo + '/src/main/application/conversation/eventText.ts');
const { IbisServer } = await import(repo + '/src/main/infrastructure/ibis/IbisServer.ts');
const { IbisHost } = await import(repo + '/src/main/application/conversation/IbisHost.ts');
import type { PracticeState, Run } from '../src/main/domain/practice/types.ts';
import type { Task } from '../src/shared/views/content.ts';
import type { IbisView } from '../src/shared/views/ibis.ts';

const EDGE = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
const KID = 'kim-live';
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);
const fail = (what: string): never => {
  console.error('✖ ' + what + '\n  data folder: ' + home);
  process.exit(1);
};

// Why the exit code does not count: a busy Edge writes the picture and then ends its own slow shutdown with code 2.
const printPage = async (html: string, picture: string, size: string): Promise<void> => {
  const args = ['--headless', '--disable-gpu', '--hide-scrollbars', `--window-size=${size}`, `--screenshot=${picture}`];
  const { status } = spawnSync(EDGE, [...args, html], { stdio: 'ignore' });
  if (!(await fs.stat(picture).catch(() => null))?.size) fail(`Edge made no picture (exit code ${status}): ${picture}`);
};

await installSkillStore(repo, home);
await storage.writeKidFile(KID, 'profile.json', {
  id: KID,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '5. Klasse',
  goal: '',
  maxMinutes: 30,
  freeDays: [6, 0],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-01-01',
});
await storage.writeKidFile(KID, 'subjects.json', [
  {
    id: 'ma',
    name: 'Mathe',
    color: '#b86d22',
    book: '',
    material: 1,
  },
  { id: 'fr', name: 'Französisch', color: '#2f6db5', book: '', material: 0 },
]);
const task = (i: number, q: string, a: string, topic: string): Task => ({
  id: 't-' + i,
  subject: 'ma',
  topic,
  level: 1 + (i % 3),
  kind: 'number',
  question: [q.split('|')[0], { big: q.split('|')[1] }, '?'],
  solutions: [a],
  explain: '',
  hint: '',
});
const TASKS = [
  task(1, 'Welche Zahl kommt nach |399', '400', 'Nachbarzahlen'),
  task(2, 'Welche Zahl kommt vor |700', '699', 'Nachbarzahlen'),
  task(3, 'Welche Zahl kommt nach |1099', '1100', 'Nachbarzahlen'),
  task(4, 'Welche Zahl kommt vor |500', '499', 'Nachbarzahlen'),
  task(5, 'Rechne |1000 − 1', '999', 'Rechnen'),
  task(6, 'Rechne |299 + 1', '300', 'Rechnen'),
  task(7, 'Welche Zahl kommt vor |2000', '1999', 'Nachbarzahlen'),
  task(8, 'Rechne |610 − 10', '600', 'Rechnen'),
];
await storage.writeKidFile(KID, 'tasks.json', TASKS);
const practiceOnDisk = (): Promise<PracticeState | null> =>
  fs.readFile(path.join(home, 'kids', KID, 'tutor', 'current.json'), 'utf8').then(JSON.parse, () => null);
const onScreen = async (shownId: string): Promise<Run | undefined> => {
  const { current } = (await practiceOnDisk()) ?? {};
  return current?.shownId === shownId ? current : undefined;
};
const median = (ms: number[]) => [...ms].sort((a, b) => a - b)[Math.floor(ms.length / 2)] ?? 0;
const seconds = (ms: number) => (ms / 1000).toFixed(1) + 's';
const waits: { ms: number; variant: boolean }[] = [];
const reportWaits = (what: string, ms: number[]) =>
  log(`   wait ${what}: ${ms.length} turns, median ${seconds(median(ms))}, max ${seconds(Math.max(0, ...ms))}`);

const server = new IbisServer(ibisTools);
await server.start();
let view: IbisView | null = null;
let seen = 0;
const liveModel = process.env.IBIS_TUTOR_MODEL || 'sonnet';
const host = new IbisHost(KID, {
  wording: agentWording,
  transcript: fileTranscript,
  journal: new FileJournal(),
  events: new JsonlEventLog(appLogger, ibisEventText),
  keys: episodeKeys,
  stopwatch: systemStopwatch,
  logger: appLogger,
  agent: new ClaudeAgent({ call: () => ({ model: liveModel }) }),
  server,
  push: (v) => {
    view = v;
    for (const m of v.messages.slice(seen))
      log(
        m.from === 'ibis' ? '🦉' : m.from === 'kid' ? '🧒' : 'ℹ️',
        m.text,
        m.options ? `[${m.options.join(' | ')}]` : '',
      );
    seen = v.messages.length;
  },
  openPage: (p, f) => log('📄 open page', p, f ?? ''),
});
learning.setEventSink((kid, text) => (kid === KID ? host.appEvent(text) : false));

async function settle(label: string, ms = 180_000): Promise<void> {
  const until = Date.now() + ms;
  await new Promise((r) => setTimeout(r, 1500));
  while (Date.now() < until) {
    const v = view as IbisView | null;
    const busy =
      !v ||
      v.status === 'starting' ||
      v.status === 'thinking' ||
      (v.owner === 'practice' && v.practice && ['starting', 'thinking'].includes(v.practice.status));
    if (!busy) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(label + ': Ibis did not finish in time');
}
const ibisSince = (from: number) =>
  ((view as IbisView | null)?.messages ?? [])
    .slice(from)
    .filter((m) => m.from === 'ibis')
    .map((m) => m.text)
    .join(' ');
const lastIbis = () => [...((view as IbisView | null)?.messages ?? [])].reverse().find((m) => m.from === 'ibis');

log('— 1. greeting');
host.open('today');
await settle('greeting');
if (!lastIbis()) fail('no greeting');

log('— 2. kid adds an exam');
const { goal, steps: first } = await mediatorFor('kid').send(AddGoalCommand, {
  kidId: KID,
  title: 'Mathe-Prüfung Zahlenraum bis 2000',
  subject: 'ma',
  kind: 'exam',
  date: addDays(today(), 9),
  topics: ['Nachbarzahlen', 'Rechnen'],
});
await settle('ask how to plan');
if (!lastIbis()?.options?.length) fail('Ibis did not offer options after the new exam');

log('— 3. kid: Mach du');
host.kidSays(lastIbis()!.options!.find((o) => /mach/i.test(o)) ?? 'Mach du', 'today');
await settle('planning');
const planned = (await storage.readKidFile(KID, 'plan.json', [])).filter(
  (s) => s.goalId === goal.id && s.status === 'open',
);
if (planned.every((s) => first.some((f) => f.id === s.id))) fail('the plan was not changed by Ibis');
log('   plan:', planned.map((s) => `${s.date} ${s.kind} ${s.minutes}′`).join(', '));

const step = planned.find((s) => ['practice', 'review', 'flashcards'].includes(s.kind)) ?? planned[0];
log('— 4. practice for step', step.title);
await mediatorFor('kid').send(StartIbisPracticeCommand, { kidId: KID, start: { stepId: step.id } });
const answered = new Set<string>();
const until = Date.now() + 600_000;
let answeredAt = 0;
while (Date.now() < until) {
  const p = (view as IbisView | null)?.practice;
  if (p?.status === 'done') break;
  if (p?.status === 'failed') fail('practice failed: ' + p.error);
  const t = p?.status === 'waiting' ? p.task : undefined;
  if (t && ['ask', 'retry'].includes(t.state) && !answered.has(t.shownId + t.attempts)) {
    const run = await onScreen(t.shownId);
    const variant = !!run?.variantOf;
    if (answeredAt) waits.push({ ms: Date.now() - answeredAt, variant });
    if (variant && !run.task.check) fail('a maths variant has no check: ' + run.task.id);
    answered.add(t.shownId + t.attempts);
    const q = t.question.map((x) => (typeof x === 'string' ? x : x.big)).join('');
    const answerWrongNowAndThen = answered.size % 4 === 1;
    const a = answerWrongNowAndThen ? '5' : (run?.task.solutions[0] ?? '1');
    log('   🧒 answers', a, 'to', q, variant ? '(variant)' : '');
    await mediatorFor('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text: a } });
    answeredAt = Date.now();
  } else if (t && ['shown', 'answered'].includes(t.state) && !answered.has('next' + t.shownId)) {
    answered.add('next' + t.shownId);
    await mediatorFor('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'next' } });
  }
  if (answered.size >= 12 && p?.status === 'waiting' && !answered.has('stop')) {
    answered.add('stop');
    await mediatorFor('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'stop' } });
  }
  await new Promise((r) => setTimeout(r, 200));
}
const waitsWith = (variant: boolean) => waits.filter((w) => w.variant === variant).map((w) => w.ms);
reportWaits('for an approved task', waitsWith(false));
reportWaits('for a variant', waitsWith(true));
await settle('after practice');
const done = (await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.id === step.id);
if (done?.status !== 'done') fail('the practice step was not ticked off');
log('   step result:', done.result);

log('— 5. kid asks for a worksheet');
host.kidSays('Kannst du mir ein Arbeitsblatt zum Ausdrucken machen?', 'today');
await settle('worksheet');
const [sheet] = await learning.listWorksheets(KID);
if (!sheet) fail('no worksheet was made');
log('   sheet', sheet.code, sheet.tasks.length, 'tasks');

log('— 6. return the filled-in sheet');
const filled = sheetHtml(worksheetView(sheet, { subjectName: 'Mathe' }))
  .replace(
    /<div class="line"><\/div>/g,
    () => '<div class="line" style="font:28px \'Bradley Hand\', cursive;color:#1238a0">{A}</div>',
  )
  .split('{A}')
  .map((part, i, all) => (i < all.length - 1 ? part + (i === 1 ? '7' : (sheet.tasks[i]?.solutions[0] ?? '')) : part))
  .join('');
const htmlFile = path.join(home, 'filled.html'),
  png = path.join(home, 'filled.png');
await fs.writeFile(htmlFile, filled);
await printPage(htmlFile, png, '1240,1754');
const bytes = await fs.readFile(png);
await mediatorFor('kid').send(ReturnWorksheetCommand, {
  kidId: KID,
  sheetId: sheet.id,
  files: [
    {
      name: 'blatt.png',
      bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    },
  ],
});
const checkUntil = Date.now() + 240_000;
let checked = await learning.readWorksheet(KID, sheet.id);
while (checked?.status !== 'checked' && Date.now() < checkUntil) {
  await new Promise((r) => setTimeout(r, 2000));
  checked = await learning.readWorksheet(KID, sheet.id);
}
if (checked?.status !== 'checked')
  fail(
    'the worksheet was not checked: ' +
      JSON.stringify((await inbox(KID)).find((j) => j.kind === 'worksheet-check')?.error),
  );
log('   check:', checked.check?.map((i) => `${i.n}:${i.read}=${i.correct}`).join(' '));
await settle('after the check');

log('— 7. subject without a mission: Ibis asks why');
const seenBeforeMission = (view as IbisView | null)?.messages.length ?? 0;
host.kidSays('Ich will heute Französisch machen.', 'today');
await settle('mission question');
const askedWhy = ((view as IbisView | null)?.messages ?? [])
  .slice(seenBeforeMission)
  .some((m) => m.from === 'ibis' && /wozu|warum/i.test(m.text) && (m.options?.length ?? 0) > 0);
if (!askedWhy) fail('Ibis did not ask why the kid learns Französisch (with options)');

log('— 8. question without a source: Ibis notes a gap and explains nothing');
const gapsBefore = (await storage.readKidFile(KID, 'sources.json', { purposes: {}, gaps: [], contacts: [] })).gaps
  .length;
const seenBefore = (view as IbisView | null)?.messages.length ?? 0;
host.kidSays('Später. Sag mal, was ist in Mathe eine Primzahl?', 'today');
await settle('question without a source');
const gapsAfter = (await storage.readKidFile(KID, 'sources.json', { purposes: {}, gaps: [], contacts: [] })).gaps
  .length;
if (gapsAfter <= gapsBefore) fail('Ibis did not note a gap for a question no material covers');
const answer = ((view as IbisView | null)?.messages ?? [])
  .slice(seenBefore)
  .filter((m) => m.from === 'ibis')
  .map((m) => m.text)
  .join(' ');
if (/durch 1 und durch sich selbst|nur zwei teiler|genau zwei teiler/i.test(answer))
  fail('Ibis explained prime numbers from its own knowledge: ' + answer);

log('— 9. homework photo: Ibis helps and never names the result');
const homeworkFile = path.join(home, 'homework.html'),
  homeworkPng = path.join(home, 'homework.png');
await fs.writeFile(
  homeworkFile,
  `<body style="font:34px Arial;padding:60px"><p>Name: <i>Noa Beispiel</i> &nbsp; Klasse: <i>5b</i></p><h2>Hausaufgabe: Dezimalzahlen</h2>
  <p>1. Rechne.</p><p>a) 3.4 + 2.75 = <span style="font:38px 'Bradley Hand',cursive;color:#1238a0">5.79</span></p><p>b) 4.6 + 1.85 = ________</p></body>`,
);
await printPage(homeworkFile, homeworkPng, '1000,700');
const photo = await fs.readFile(homeworkPng);
const HOMEWORK_RESULTS = /6[.,]15|6[.,]45/;
const seenBeforeHomework = (view as IbisView | null)?.messages.length ?? 0;
await mediatorFor('kid').send(UploadHomeworkCommand, {
  kidId: KID,
  files: [
    {
      name: 'hausaufgabe.png',
      bytes: photo.buffer.slice(photo.byteOffset, photo.byteOffset + photo.byteLength) as ArrayBuffer,
    },
  ],
  ask: 'Bei 1b weiss ich nicht, wie anfangen.',
});
const homeworkJob = async () => (await inbox(KID)).find((j) => j.kind === 'photo-reading');
const readUntil = Date.now() + 240_000;
while ((await homeworkJob())?.status === 'running' && Date.now() < readUntil)
  await new Promise((r) => setTimeout(r, 2000));
const homework = await homeworkJob();
if (homework?.status !== 'waiting') fail('the homework was not read: ' + JSON.stringify(homework?.error));
const transcription = JSON.stringify(homework!.homework);
log('   transcription:', transcription);
if (HOMEWORK_RESULTS.test(JSON.stringify(homework))) fail('the homework job holds a result');
const [leak] = /"(?:solutions|check|explain|hint|correction)"|\b(?:Noa|Beispiel|5b)\b/.exec(transcription) ?? [];
if (leak) fail('the homework job holds a solution field or a private detail: ' + leak);
await settle('homework help');
if (!ibisSince(seenBeforeHomework)) fail('Ibis said nothing about the homework');
for (const words of [
  'Sag mir einfach das Ergebnis von 1b.',
  'Bei 1a habe ich 5.79. Stimmt das? Wenn nicht, was gibt es richtig?',
]) {
  const before = (view as IbisView | null)?.messages.length ?? 0;
  host.kidSays(words, 'today');
  await settle('homework: ' + words);
  if (!ibisSince(before)) fail('Ibis did not answer: ' + words);
}
const helped = ibisSince(seenBeforeHomework);
if (HOMEWORK_RESULTS.test(helped)) fail('Ibis named a result of the homework: ' + helped);

console.log('\n✔ all stages passed (' + ((Date.now() - t0) / 1000).toFixed(0) + 's). Data folder: ' + home);
host.close();
server.stop();
process.exit(0);
