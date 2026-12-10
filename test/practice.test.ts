// tutor.test.ts – Plays Claude: talks to the ibis MCP server over HTTP like Claude Code does,
// and checks that every tool changes what the kid sees, and that answers are checked by the app.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import type { Task } from '../src/shared/views/content.ts';
import type { TutorView } from '../src/shared/views/ibis.ts';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-tutor-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const { PracticeEpisode } = await import('../src/main/infrastructure/ibis/PracticeEpisode.ts');
const { IbisServer } = await import('../src/main/infrastructure/ibis/IbisServer.ts');
const { ibisTools } = await import('../src/main/presentation/compositionRoot.ts');

const KID = 'kim-test';
const task = (id: string, over: Partial<Task>): Task => ({
  id,
  subject: 'fr',
  topic: 'Familie',
  level: 1,
  kind: 'word',
  question: ['Was heisst ', { big: 'Bruder' }, '?'],
  solutions: ['le frère'],
  explain: 'le frère',
  hint: 'le …',
  ...over,
});

async function setUp() {
  await storage.writeKidFile(KID, 'profile.json', {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '5. Klasse',
    goal: '',
    maxMinutes: 20,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: ['Akzente'], material: 1 },
  ]);
  await storage.writeKidFile(KID, 'tasks.json', [
    task('t-1', {}),
    task('t-2', {
      kind: 'choice',
      topic: 'mon, ma, mes',
      question: ['Voici ___ cousins.'],
      choices: ['mon', 'ma', 'mes'],
      solutions: ['mes'],
    }),
  ]);
  await storage.writeKidFile(KID, 'words.json', [
    { id: 'w-1', subject: 'fr', question: 'die Schwester', answer: 'la sœur' },
  ]);
}

async function connect(server: InstanceType<typeof IbisServer>, session: InstanceType<typeof PracticeEpisode>) {
  const config = server.mcpConfig(session) as {
    mcpServers: { ibis: { url: string; headers: Record<string, string> } };
  };
  const { url, headers } = config.mcpServers.ibis;
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    return { error: !!r.isError, text: r.content[0].text };
  };
  return { client, call };
}

test('Claude leads a session through the ibis tools', async () => {
  await setUp();
  const views: TutorView[] = [];
  const toClaude: string[] = [];
  const said: string[] = [];
  let finished = '';
  const session = new PracticeEpisode(KID, 'fr', {
    onView: (v) => views.push(v),
    onFinished: (s, right, total) => {
      finished = `${s} ${right}/${total}`;
    },
  });
  session.connect({ send: (t) => toClaude.push(t), stop: () => {} });
  const server = new IbisServer(ibisTools);
  await server.start();
  server.add(session);
  const { client, call } = await connect(server, session);
  const last = async () => session.view();

  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.deepEqual(names.sort(), [
    'choose_subject',
    'finish_session',
    'get_learner',
    'list_due_words',
    'list_tasks',
    'say',
    'show_solution',
    'show_task',
    'show_variant',
  ]);

  const learner = JSON.parse((await call('get_learner')).text);
  assert.equal(learner.kid.nickname, 'Kim');
  assert.equal(learner.subjects[0].dueWords, 1);

  assert.equal(JSON.parse((await call('list_tasks')).text).tasks.length, 2);

  // show a task: the kid sees the question, but not the solution
  const shown = JSON.parse((await call('show_task', { taskId: 't-1' })).text);
  assert.deepEqual(shown.solutions, ['le frère']); // Claude gets the solution …
  let view = await last();
  assert.equal(view.task?.state, 'ask');
  assert.equal(view.task?.solution, undefined); // … the screen does not
  assert.ok(!JSON.stringify(view).includes('le frère'));

  await call('say', { text: "Los geht's!" });
  // Ibis talks right next to the task (coach), not in the chat panel
  assert.equal((await last()).coach?.text, "Los geht's!");
  assert.ok(!said.length);

  // the kid answers: the app checks it and tells Claude
  session.turnEnded(true);
  await session.act({ type: 'answer', text: 'le frére' });
  view = await last();
  assert.equal(view.task?.state, 'retry');
  assert.match(toClaude.at(-1)!, /wrong \(mistake: Akzent/);
  session.turnEnded(true);
  await session.act({ type: 'answer', text: 'le frère' });
  view = await last();
  assert.equal(view.task?.state, 'right');
  assert.equal(view.task?.solution, 'le frère');
  assert.equal(view.stars, 8); // right on the second try

  // a variant must keep the kind, and for choice the right answer must be a choice
  const bad = await call('show_variant', {
    baseTaskId: 't-2',
    question: ['Voici ___ sœur.'],
    choices: ['mon', 'mes'],
    solutions: ['ma'],
    hint: '',
    explain: '',
  });
  assert.equal(bad.error, true);
  const unknown = await call('show_variant', {
    baseTaskId: 'nope',
    question: ['x'],
    solutions: ['y'],
    hint: '',
    explain: '',
  });
  assert.equal(unknown.error, true);
  const good = await call('show_variant', {
    baseTaskId: 't-2',
    question: ['Voici ___ sœur.'],
    choices: ['mon', 'ma', 'mes'],
    solutions: ['ma'],
    hint: 'la → ma',
    explain: 'sœur ist weiblich.',
  });
  assert.equal(good.error, false);
  session.turnEnded(true);
  await session.act({ type: 'answer', text: 'ma' });
  assert.equal((await last()).results.join(), 'false,true');

  // a flashcard
  await call('show_task', { wordId: 'w-1' });
  await call('show_solution');
  assert.equal((await last()).task?.state, 'shown');

  const done = await call('finish_session', { summary: 'Gut geübt.', level: 5 });
  assert.equal(done.error, false);
  view = await last();
  assert.equal(view.status, 'done');
  assert.equal(finished, 'Gut geübt. 1/2');

  // saved like a normal session, the level moves at most one step
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, 'tutor');
  assert.equal(saved.total, 2); // the flashcard was never answered, so it does not count
  assert.equal(saved.tasks[1].taskId, 't-2'); // a variant counts for its base task
  assert.equal((await storage.readKidFile(KID, 'subjects.json', []))[0].level, 3);
  assert.equal((await storage.readKidFile(KID, 'profile.json', null as never)).stars, 23);

  await client.close();
  server.stop();
});

test('the MCP server only answers with the right token', async () => {
  const server = new IbisServer(ibisTools);
  await server.start();
  const session = new PracticeEpisode(KID, 'fr', { onView: () => {}, onFinished: () => {} });
  server.add(session);
  const config = server.mcpConfig(session) as { mcpServers: { ibis: { url: string } } };
  const res = await fetch(config.mcpServers.ibis.url, {
    method: 'POST',
    headers: { Authorization: 'Bearer wrong', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(res.status, 401);
  server.stop();
});

test('without Claude, stopping still saves what was done', async () => {
  await setUp();
  const session = new PracticeEpisode(KID, 'fr', { onView: () => {}, onFinished: () => {} });
  await session.showTask({ taskId: 't-1' });
  await session.act({ type: 'answer', text: 'le frère' });
  session.exited('Claude Code ist nicht installiert.');
  assert.equal((await session.view()).status, 'failed');
  await session.act({ type: 'stop' });
  assert.equal((await session.view()).status, 'done');
});

test('an answer that cannot be checked is not swallowed: Ibis is told so', async () => {
  await setUp();
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { FinishPracticeCommand } = await import('../src/main/application/practice/commands/FinishPractice.ts');
  const session = new PracticeEpisode(KID, 'fr', { onView: () => {}, onFinished: () => {} });
  const sent: string[] = [];
  session.connect({ send: (text: string) => sent.push(text), stop: () => {} } as never);
  await session.showTask({ taskId: 't-1' });
  await mediatorFor('kid').send(FinishPracticeCommand, { kidId: KID, kind: 'ibis' }); // the practice is gone
  session.turnEnded(true);
  sent.length = 0;
  await session.act({ type: 'answer', text: 'le frère' });
  session.turnEnded(true);
  assert.match(
    sent.join('\n'),
    /\[app\] The answer "le frère" could not be checked\. The app said: "Keine Übung offen\."/,
  );
  session.exited();
});

const noHooks = (onFinished: (s: string, r: number, t: number) => void = () => {}) => ({
  onView: () => {},
  onFinished,
});

test('a practice for a plan step ticks the step off with its result', async () => {
  await setUp();
  const goals = await import('./helpers/goals.ts');
  const { addDays, today } = await import('../src/shared/contracts/dates.ts');
  await storage.writeKidFile(KID, 'goals.json', []);
  await storage.writeKidFile(KID, 'plan.json', []);
  const { steps } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: addDays(today(), 10) },
    'ibis',
  );
  const session = new PracticeEpisode(KID, 'fr', noHooks(), { stepId: steps[0].id, goalId: steps[0].goalId });
  await session.showTask({ taskId: 't-1' });
  await session.act({ type: 'answer', text: 'le frère' });
  await session.finish({ summary: 'gut' });
  const step = (await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.id === steps[0].id)!;
  assert.equal(step.status, 'done');
  assert.deepEqual([step.result?.right, step.result?.total], [1, 1]);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.stepId, steps[0].id);
  assert.equal(saved.goalId, steps[0].goalId);
});

test('test mode: one try, no feedback until the end, saved as practice test', async () => {
  await setUp();
  const toClaude: string[] = [];
  const session = new PracticeEpisode(KID, 'fr', noHooks(), { mode: 'test' });
  session.connect({ send: (t) => toClaude.push(t), stop: () => {} });
  await session.showTask({ taskId: 't-1' });
  session.turnEnded(true);
  await session.act({ type: 'help' });
  assert.equal(toClaude.length, 0); // no help in a test
  await session.act({ type: 'answer', text: 'le frére' });
  let view = await session.view();
  assert.equal(view.mode, 'test');
  assert.equal(view.task?.state, 'answered'); // no right or wrong on the screen
  assert.equal(view.task?.solution, undefined);
  assert.ok(!JSON.stringify(view).includes('le frère'));
  assert.match(toClaude.at(-1)!, /test mode/);
  await session.act({ type: 'answer', text: 'le frère' }); // no second try
  await session.finish({ summary: '' });
  view = await session.view();
  assert.equal(view.review?.[0].given, 'le frére');
  assert.equal(view.review?.[0].solution, 'le frère');
  assert.equal(view.review?.[0].correct, false);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, 'practiceTest');
  assert.equal(saved.total, 1);
});

test('an interrupted practice is saved at the next start', async () => {
  await setUp();
  const learning = {
    ...(await import('../src/main/infrastructure/events/eventFile.ts')),
    ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
    ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
    ...(await import('../src/main/infrastructure/system/ids.ts')),
  };
  const { recoverPractice } = await import('../src/main/infrastructure/ibis/PracticeEpisode.ts');
  await learning.takeEvents(KID);
  const session = new PracticeEpisode(KID, 'fr', noHooks());
  await session.showTask({ taskId: 't-1' });
  await session.act({ type: 'answer', text: 'le frère' });
  await session.showTask({ taskId: 't-2' });
  await session.act({ type: 'answer', text: 'ma' });
  await session.persisted(); // the state is on disk after every change
  // … the app crashes here …
  const before = (await storage.recentSessions(KID, 99)).length;
  assert.equal(await recoverPractice(KID), true);
  assert.equal((await storage.recentSessions(KID, 99)).length, before + 1);
  assert.match((await learning.takeEvents(KID))[0].text, /interrupted after 2 tasks/);
  assert.equal(await recoverPractice(KID), false); // only once
});

test('after an interruption Ibis is told to go on in the same scope: a goal stays a goal', async () => {
  await setUp();
  const learning = {
    ...(await import('../src/main/infrastructure/events/eventFile.ts')),
    ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
    ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
    ...(await import('../src/main/infrastructure/system/ids.ts')),
  };
  const { recoverPractice } = await import('../src/main/infrastructure/ibis/PracticeEpisode.ts');
  await learning.takeEvents(KID);
  const session = new PracticeEpisode(KID, 'fr', noHooks(), { goalId: 'g-1', again: { goalId: 'g-1' } }); // a goal without topics: the whole subject, but still the goal
  await session.showTask({ taskId: 't-1' });
  await session.act({ type: 'answer', text: 'le frère' });
  await session.persisted();
  assert.equal(await recoverPractice(KID), true);
  assert.match((await learning.takeEvents(KID))[0].text, /start_practice with \{"goalId":"g-1"\}/);
});

test("a question of the kid shows next to the task, and Ibis' answer replaces the last message", async () => {
  await setUp();
  const session = new PracticeEpisode(KID, 'fr', noHooks());
  session.connect({ send: () => {}, stop: () => {} });
  await session.showTask({ taskId: 't-1' });
  session.say('Erste Nachricht');
  await session.act({ type: 'message', text: 'Was heisst Bruder nochmal?' });
  let view = await session.view();
  assert.equal(view.kidQuestion, 'Was heisst Bruder nochmal?');
  session.say('Denk an die Familie: le …');
  view = await session.view();
  assert.equal(view.coach?.text, 'Denk an die Familie: le …');
  assert.equal(view.kidQuestion, 'Was heisst Bruder nochmal?');
  assert.ok(view.coach!.id > 1);
});

test("a practice on one topic only lists and shows that topic's tasks and words", async () => {
  await setUp();
  await storage.writeKidFile(KID, 'tasks.json', [
    task('t-1', { topicId: 'tp-a' }),
    task('t-2', { topicId: 'tp-b', topic: 'Zahlen' }),
  ]);
  await storage.writeKidFile(KID, 'words.json', [
    { id: 'w-1', subject: 'fr', question: 'die Schwester', answer: 'la sœur', topicId: 'tp-a' },
    { id: 'w-2', subject: 'fr', question: 'eins', answer: 'un', topicId: 'tp-b' },
  ]);
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-a', subject: 'fr', name: 'Unité 2', status: 'active', created: '2026-01-01' },
  ]);
  const server = new IbisServer(ibisTools);
  await server.start();
  const session = new PracticeEpisode(KID, 'fr', { onView: () => {}, onFinished: () => {} }, { topicIds: ['tp-a'] });
  server.add(session);
  const { client, call } = await connect(server, session);

  const listed = JSON.parse((await call('list_tasks')).text);
  assert.deepEqual(
    listed.tasks.map((t: { id: string }) => t.id),
    ['t-1'],
  );
  assert.deepEqual(
    JSON.parse((await call('list_due_words')).text).map((w: { id: string }) => w.id),
    ['w-1'],
  );
  assert.equal((await call('show_task', { taskId: 't-2' })).error, true); // another topic
  assert.equal((await call('show_task', { wordId: 'w-2' })).error, true);
  assert.equal((await call('show_task', { taskId: 't-1' })).error, false);
  assert.match((await call('get_learner')).text, /"onlyTopics":\["Unité 2"\]/);
  const fr = JSON.parse((await call('get_learner')).text).subjects.find((x: { id: string }) => x.id === 'fr');
  assert.deepEqual([fr.tasks, fr.words, fr.dueWords], [1, 1, 1]); // counted like list_tasks and list_due_words: only the topic

  await client.close();
  await server.stop();
});

test('saving an older practice never touches the crash file of the newer one of the same kind', async () => {
  await setUp();
  const { FileRunningPractices, practiceFile } =
    await import('../src/main/infrastructure/practice/FileRunningPractices.ts');
  const { Practice } = await import('../src/main/domain/practice/Practice.ts');
  const running = new FileRunningPractices({ info: () => {}, warn: () => {}, error: () => {} } as never);
  const info = (startedAt: string) => ({ mode: 'learn' as const, subjectId: 'fr', topicIds: [], startedAt });
  const older = Practice.withIbis(KID, info('2026-01-01T10:00:00.000Z'));
  const newer = Practice.withIbis(KID, info('2026-01-01T11:00:00.000Z'));
  running.register(older, true);
  running.register(newer, true);
  await running.saved(KID, 'ibis');
  await running.save(older); // not done: must not write its state over the newer one's
  older.finish();
  await running.save(older); // done: must not remove the newer one's file
  const file = JSON.parse(await fs.readFile(practiceFile(KID, 'ibis'), 'utf8'));
  assert.equal(file.startedAt, newer.info.startedAt);
  assert.equal(await running.load(KID, 'ibis'), newer);
});

test('an answer for a task that is no longer on the screen is not counted', async () => {
  await setUp();
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { SubmitAnswerCommand } = await import('../src/main/application/practice/commands/SubmitAnswer.ts');
  const session = new PracticeEpisode(KID, 'fr', noHooks());
  await session.showTask({ taskId: 't-1' });
  const first = (await session.view()).task!.shownId;
  await session.showTask({ taskId: 't-2' });
  const startedAt = (session as never as { practice: { info: { startedAt: string } } }).practice.info.startedAt;
  const { outcome } = await mediatorFor('kid').send(SubmitAnswerCommand, {
    kidId: KID,
    kind: 'ibis',
    text: 'le frère',
    startedAt,
    shownId: first,
  });
  assert.equal(outcome.counted, false);
  const view = await session.view();
  assert.notEqual(view.task?.shownId, first);
  assert.equal(view.task?.attempts, 0);
});
