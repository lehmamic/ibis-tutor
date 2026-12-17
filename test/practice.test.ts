import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { test } from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import type { AgentConversationJob as ConversationJob } from '../src/main/application/abstractions/IAgentConversations.ts';
import { answerStars } from '../src/main/domain/progress/rewards.ts';
import type { Task } from '../src/shared/views/content.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-tutor-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const { IbisServer } = await import('../src/main/infrastructure/ibis/IbisServer.ts');
const { IbisHost } = await import('../src/main/application/conversation/IbisHost.ts');
const conversationPorts = (await import('./helpers/conversationPorts.ts')).fileConversationPorts();
const { PracticeEpisode } = await import('../src/main/application/conversation/PracticeEpisode.ts');
const { ibisTools } = await import('../src/main/presentation/compositionRoot.ts');
const ibis = await import('./helpers/ibis.ts');
const { ShowTaskCommand } = await import('../src/main/application/ibis/commands/ShowTask.ts');
const { PracticeSayCommand } = await import('../src/main/application/ibis/commands/PracticeSay.ts');
const { FinishSessionCommand } = await import('../src/main/application/ibis/commands/FinishSession.ts');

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
    about: '',
    maxMinutes: 20,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', material: 1 },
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

type Server = InstanceType<typeof IbisServer>;
type Session = InstanceType<typeof PracticeEpisode>;
type Fake = { job: ConversationJob; sent: string[] };

async function practiceWith(start: Parameters<typeof ibis.startPractice>[1], server?: Server) {
  const fakes: Fake[] = [];
  const own = server ?? new IbisServer(() => {});
  const host = new IbisHost(KID, {
    ...conversationPorts,
    start: (job) => {
      const fake: Fake = { job, sent: [] };
      fakes.push(fake);
      return { send: (t) => fake.sent.push(t), stop: () => {} };
    },
    push() {},
    openPage() {},
    server: own,
  });
  await ibis.startPractice(KID, start);
  const session = host.practice()!;
  const toClaude = fakes.find((f) => f.sent[0]?.includes('ibis:practice-session'))!.sent;
  const warm = fakes.find((f) => f.sent[0] && !f.sent[0].includes('ibis:practice-session'))!;
  const show = (args: { taskId?: string; wordId?: string }) => ibis.tool(ShowTaskCommand, session, args);
  const finish = (summary: string) => ibis.tool(FinishSessionCommand, session, { summary });
  return { host, session, toClaude, warm, show, finish };
}

async function connect(server: Server, session: Session) {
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
  const server = new IbisServer(ibisTools);
  await server.start();
  const { host, session, toClaude, warm } = await practiceWith({ subjectId: 'fr' }, server);
  const { client, call } = await connect(server, session);
  const last = () => session.view();

  const listed = (await client.listTools()).tools;
  const finishTool = listed.find((t) => t.name === 'finish_session')!.inputSchema;
  assert.deepEqual(finishTool.required, ['summary']);
  const names = listed.map((t) => t.name);
  assert.deepEqual(names.sort(), [
    'add_learning_record',
    'add_note',
    'add_term',
    'choose_subject',
    'finish_session',
    'get_learner',
    'get_topic_state',
    'get_workspace',
    'list_glossary',
    'list_learning_records',
    'list_sources',
    'list_tasks',
    'next_round',
    'note_gap',
    'record_diagnosis',
    'say',
    'show_model',
    'show_solution',
    'show_task',
    'show_variant',
  ]);
  assert.ok(!names.includes('request_source_search'), 'the web search never runs from practice');

  const learner = JSON.parse((await call('get_learner')).text);
  assert.equal(learner.kid.nickname, 'Kim');
  assert.equal(JSON.parse((await call('get_workspace', { subjectId: 'fr' })).text).mission, null);
  assert.match((await call('add_note', { text: 'Mag kurze Runden.', subjectId: 'fr' })).text, /Mag kurze Runden/);
  assert.equal(
    (await call('add_learning_record', { subjectId: 'fr', kind: 'understood', title: 'Begleiter', text: 'Kennt le.' }))
      .text,
    'Saved as LR-0001.',
  );
  assert.deepEqual(
    JSON.parse((await call('list_learning_records', { subjectId: 'fr' })).text).map((r: { id: string }) => r.id),
    ['LR-0001'],
  );
  const term = await call('add_term', {
    subjectId: 'fr',
    term: 'Begleiter',
    definition: 'Steht vor dem Nomen.',
    evidence: 'Hat le erklärt.',
  });
  assert.equal(term.error, false, term.text);
  assert.deepEqual(
    JSON.parse((await call('list_glossary', { subjectId: 'fr' })).text).map((t: { term: string }) => t.term),
    ['Begleiter'],
  );
  assert.equal((await call('note_gap', { subjectId: 'fr', text: 'Uhrzeit' })).error, false);
  const sources = JSON.parse((await call('list_sources', { subjectId: 'fr' })).text);
  assert.ok(sources.gaps.some((g: { text: string; reported: boolean }) => g.text === 'Uhrzeit' && g.reported));
  assert.deepEqual(learner.subjects[0].learning, { total: 3, practised: 0, due: 0, secure: 0, dueSecure: 0 });
  const round = async () => JSON.parse((await call('next_round')).text).items;

  const noSubject = await call('choose_subject', { subjectId: 'xx' });
  assert.equal(noSubject.error, true);
  assert.match(noSubject.text, /Unknown subject/);
  assert.equal((await call('choose_subject', { subjectId: 'fr' })).text, 'Subject set: fr');

  assert.equal(JSON.parse((await call('list_tasks')).text).tasks.length, 2);
  assert.deepEqual(
    (await round()).map((x: Record<string, string>) => [x.wordId ?? x.taskId, x.method, x.reason]),
    [
      ['w-1', 'Karteikasten', 'never practised'],
      ['t-1', 'Karteikasten', 'never practised'],
      ['t-2', 'Karteikasten', 'never practised'],
    ],
  );

  const shown = JSON.parse((await call('show_task', { taskId: 't-1' })).text);
  assert.deepEqual(shown.solutions, ['le frère']);
  let view = last();
  assert.equal(view.task?.state, 'ask');
  assert.equal(view.task?.solution, undefined);
  assert.ok(!JSON.stringify(view).includes('le frère'));

  await call('say', { text: "Los geht's!" });
  assert.equal(last().coach?.text, "Los geht's!");

  session.turnEnded(true);
  await ibis.act(KID, { type: 'answer', text: 'le frére' });
  view = last();
  assert.equal(view.task?.state, 'retry');
  assert.match(toClaude.at(-1)!, /wrong \(mistake: Akzent/);
  session.turnEnded(true);
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  view = last();
  assert.equal(view.task?.state, 'right');
  assert.equal(view.task?.solution, 'le frère');
  assert.equal(view.stars, answerStars(2));
  assert.deepEqual(
    (await round()).map((x: Record<string, string>) => [x.wordId ?? x.taskId, x.reason]),
    [
      ['w-1', 'never practised'],
      ['t-2', 'never practised'],
      ['t-1', 'again after a mistake'],
    ],
    'a missed item comes back, but not at once',
  );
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
  await ibis.act(KID, { type: 'answer', text: 'ma' });
  assert.equal(last().results.join(), 'false,true');

  await call('show_task', { wordId: 'w-1' });
  await call('show_solution');
  assert.equal(last().task?.state, 'shown');

  warm.job.onTurnEnd(true);
  const done = await call('finish_session', { summary: 'Gut geübt.' });
  assert.equal(done.error, false);
  view = last();
  assert.equal(view.status, 'done');
  assert.match(warm.sent.at(-1)!, /1 of 2 right on the first try\. Summary: Gut geübt\./);

  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, 'tutor');
  assert.equal(saved.total, 2);
  assert.equal(saved.tasks[1].taskId, 't-2');
  const states = await storage.readKidFile(KID, 'learning.json', {});
  assert.deepEqual([states['t-1'].missed, states['t-2'].streak], [true, 1], 'a variant counts for its base task');
  assert.equal((await storage.readKidFile(KID, 'profile.json', null as never)).stars, answerStars(1) + answerStars(2));

  await client.close();
  host.close();
  server.stop();
});

test('the MCP server only answers with the right token', async () => {
  const server = new IbisServer(ibisTools);
  await server.start();
  const session = new PracticeEpisode(
    KID,
    { startedAt: 'now', view: { results: [], stars: 0 } },
    { onView: () => {}, onFinished: () => {} },
    conversationPorts,
  );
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
  const { host, session, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  session.exited('Claude Code ist nicht installiert.');
  assert.equal(session.view().status, 'failed');
  await ibis.act(KID, { type: 'stop' });
  assert.equal(session.view().status, 'done');
  host.close();
});

test('an answer that cannot be checked is not swallowed: Ibis is told so', async () => {
  await setUp();
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { FinishPracticeCommand } = await import('../src/main/application/practice/commands/FinishPractice.ts');
  const { host, session, toClaude, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  await mediatorFor('kid').send(FinishPracticeCommand, { kidId: KID, kind: 'ibis' });
  session.turnEnded(true);
  toClaude.length = 0;
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  session.turnEnded(true);
  assert.match(
    toClaude.join('\n'),
    /\[app\] The answer "le frère" could not be checked\. The app said: "Keine Übung offen\."/,
  );
  host.close();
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
  const { host, show, finish } = await practiceWith({ stepId: steps[0].id });
  await show({ taskId: 't-1' });
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  await finish('gut');
  const step = (await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.id === steps[0].id)!;
  assert.equal(step.status, 'done');
  assert.deepEqual([step.result?.right, step.result?.total], [1, 1]);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.stepId, steps[0].id);
  assert.equal(saved.goalId, steps[0].goalId);
  host.close();
});

test('test mode: one try, no feedback until the end, saved as practice test', async () => {
  await setUp();
  const { host, session, toClaude, show, finish } = await practiceWith({ subjectId: 'fr', mode: 'test' });
  await show({ taskId: 't-1' });
  session.turnEnded(true);
  const told = toClaude.length;
  await ibis.act(KID, { type: 'help' });
  assert.equal(toClaude.length, told);
  await ibis.act(KID, { type: 'answer', text: 'le frére' });
  let view = session.view();
  assert.equal(view.mode, 'test');
  assert.equal(view.task?.state, 'answered');
  assert.equal(view.task?.solution, undefined);
  assert.ok(!JSON.stringify(view).includes('le frère'));
  assert.match(toClaude.at(-1)!, /test mode/);
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  await finish('');
  view = session.view();
  assert.equal(view.review?.[0].given, 'le frére');
  assert.equal(view.review?.[0].solution, 'le frère');
  assert.equal(view.review?.[0].correct, false);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, 'practiceTest');
  assert.equal(saved.total, 1);
  host.close();
});

test('an interrupted practice is saved at the next start', async () => {
  await setUp();
  const { takeEvents } = await import('./helpers/events.ts');
  await takeEvents(KID);
  const { host, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  await show({ taskId: 't-2' });
  await ibis.act(KID, { type: 'answer', text: 'ma' });
  const before = (await storage.recentSessions(KID, 99)).length;
  assert.equal(await ibis.recover(KID), true);
  assert.equal((await storage.recentSessions(KID, 99)).length, before + 1);
  assert.match((await takeEvents(KID))[0].text, /interrupted after 2 tasks/);
  assert.equal(await ibis.recover(KID), false);
  host.close();
});

test('after an interruption Ibis is told to go on in the same scope: a goal stays a goal', async () => {
  await setUp();
  const { takeEvents } = await import('./helpers/events.ts');
  await takeEvents(KID);
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-1',
      title: 'Familie',
      subject: 'fr',
      kind: 'topic',
      scope: { topicIds: [] },
      status: 'active',
      created: '',
    },
  ]);
  const { host, show } = await practiceWith({ goalId: 'g-1' });
  await show({ taskId: 't-1' });
  await ibis.act(KID, { type: 'answer', text: 'le frère' });
  assert.equal(await ibis.recover(KID), true);
  assert.match((await takeEvents(KID))[0].text, /start_practice with \{"goalId":"g-1"/);
  host.close();
});

test("a question of the kid shows next to the task, and Ibis' answer replaces the last message", async () => {
  await setUp();
  const { host, session, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  await ibis.tool(PracticeSayCommand, session, { text: 'Erste Nachricht' });
  await ibis.act(KID, { type: 'message', text: 'Was heisst Bruder nochmal?' });
  let view = session.view();
  assert.equal(view.kidQuestion, 'Was heisst Bruder nochmal?');
  await ibis.tool(PracticeSayCommand, session, { text: 'Denk an die Familie: le …' });
  view = session.view();
  assert.equal(view.coach?.text, 'Denk an die Familie: le …');
  assert.equal(view.kidQuestion, 'Was heisst Bruder nochmal?');
  assert.ok(view.coach!.id > 1);
  host.close();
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
  const { host, session } = await practiceWith({ topicId: 'tp-a' }, server);
  const { client, call } = await connect(server, session);

  const listed = JSON.parse((await call('list_tasks')).text);
  assert.deepEqual(
    listed.tasks.map((t: { id: string }) => t.id),
    ['t-1'],
  );
  assert.deepEqual(
    JSON.parse((await call('next_round')).text).items.map((x: Record<string, string>) => x.wordId ?? x.taskId),
    ['w-1', 't-1'],
  );
  assert.equal((await call('show_task', { taskId: 't-2' })).error, true);
  assert.equal((await call('show_task', { wordId: 'w-2' })).error, true);
  assert.equal((await call('show_task', { taskId: 't-1' })).error, false);
  assert.match((await call('get_learner')).text, /"onlyTopics":\["Unité 2"\]/);
  const fr = JSON.parse((await call('get_learner')).text).subjects.find((x: { id: string }) => x.id === 'fr');
  assert.deepEqual([fr.tasks, fr.words, fr.learning.total], [1, 1, 2]);
  const [state] = JSON.parse((await call('get_topic_state', { topicId: 'tp-a' })).text);
  assert.deepEqual(
    [state.phase, state.total, state.neverPractised],
    ['overview', 2, 1],
    't-1 was answered in an earlier practice of this kid, w-1 never',
  );
  assert.equal((await call('get_topic_state', { topicId: 'nope' })).error, true);

  await client.close();
  host.close();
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
  running.start(older);
  await running.save(older);
  running.start(newer);
  await running.save(newer);
  await running.save(older);
  older.finish();
  await running.save(older);
  const file = JSON.parse(await fs.readFile(practiceFile(KID, 'ibis'), 'utf8'));
  assert.equal(file.startedAt, newer.info.startedAt);
  assert.equal(await running.load(KID, 'ibis'), newer);
});

test('an answer for a task that is no longer on the screen is not counted', async () => {
  await setUp();
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { SubmitAnswerCommand } = await import('../src/main/application/practice/commands/SubmitAnswer.ts');
  const { host, session, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  const first = session.view().task!.shownId;
  await show({ taskId: 't-2' });
  const { outcome } = await mediatorFor('kid').send(SubmitAnswerCommand, {
    kidId: KID,
    kind: 'ibis',
    text: 'le frère',
    startedAt: session.startedAt,
    shownId: first,
  });
  assert.equal(outcome.counted, false);
  const view = session.view();
  assert.notEqual(view.task?.shownId, first);
  assert.equal(view.task?.attempts, 0);
  host.close();
});

test('a command fails when the running practice cannot be written', async () => {
  await setUp();
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { practiceFile } = await import('../src/main/infrastructure/practice/FileRunningPractices.ts');
  const { SubmitAnswerCommand } = await import('../src/main/application/practice/commands/SubmitAnswer.ts');
  const { host, session, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  const file = practiceFile(KID, 'ibis');
  await fs.rm(file, { force: true });
  await fs.mkdir(`${file}/blocker`, { recursive: true });
  const answer = mediatorFor('kid').send(SubmitAnswerCommand, {
    kidId: KID,
    kind: 'ibis',
    text: 'le frère',
    startedAt: session.startedAt,
    shownId: session.view().task!.shownId,
  });
  await assert.rejects(answer);
  await fs.rm(file, { recursive: true });
  host.close();
});

test('after a wrong task the solution and the words of Ibis stay until «Weiter», then the next task comes', async () => {
  await setUp();
  const { ShowSolutionCommand } = await import('../src/main/application/ibis/commands/ShowSolution.ts');
  const { host, session, toClaude, show } = await practiceWith({ subjectId: 'fr' });
  await show({ taskId: 't-1' });
  for (const text of ['le frer', 'la frère', 'le frére']) {
    session.turnEnded(true);
    await ibis.act(KID, { type: 'answer', text });
  }
  await ibis.tool(ShowSolutionCommand, session, { note: 'Bei frère steht ein è.' });
  await ibis.tool(PracticeSayCommand, session, { text: 'Lies die Lösung in Ruhe.' });
  const held = await show({ taskId: 't-2' });
  assert.equal(held.held, true);

  let view = session.view();
  assert.deepEqual(
    [view.task?.shownId, view.task?.waiting, view.task?.given, view.task?.solution],
    ['s1', true, 'le frére', 'le frère'],
  );
  assert.deepEqual(view.task?.notes, ['Bei frère steht ein è.', 'Lies die Lösung in Ruhe.']);

  session.turnEnded(true);
  await ibis.act(KID, { type: 'next' });
  view = session.view();
  assert.deepEqual([view.task?.shownId, view.task?.state, view.task?.notes], [held.shownId, 'ask', undefined]);
  assert.match(toClaude.at(-1)!, /pressed «Weiter»\. Task s2 is on the screen now/);
  host.close();
});

test('a small form slip counts as right with Ibis and alone, and shows the note', async () => {
  await setUp();
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { SubmitAnswerCommand } = await import('../src/main/application/practice/commands/SubmitAnswer.ts');
  const { StartPracticeCommand } = await import('../src/main/application/practice/commands/StartPractice.ts');
  const { FinishPracticeCommand } = await import('../src/main/application/practice/commands/FinishPractice.ts');
  const { host, session, toClaude, show } = await practiceWith({ subjectId: 'fr' });
  await show({ wordId: 'w-1' });
  session.turnEnded(true);
  await ibis.act(KID, { type: 'answer', text: 'la soeur' });
  const task = session.view().task!;
  assert.deepEqual([task.state, task.note], ['right', 'Achte noch auf das œ (o und e zusammen).']);
  assert.ok(task.diff?.given.some((p) => p.mark));
  assert.match(toClaude.at(-1)!, /right \(small form slip, counted as right: Form: œ/);
  await ibis.act(KID, { type: 'stop' });
  host.close();

  const kid = mediatorFor('kid');
  await kid.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' });
  const { answer } = await kid.send(SubmitAnswerCommand, { kidId: KID, text: 'la soeur' });
  const view = answer?.view;
  assert.deepEqual(
    [view?.task?.state, view?.task?.stars, view?.task?.note],
    ['right', answerStars(1), 'Achte noch auf das œ (o und e zusammen).'],
  );
  assert.equal(view?.hasNext, false);
  const end = await kid.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual([end?.right, end?.total], [1, 1]);
});

test('a figure task lists its params and values, and a variant with new values shows a new figure', async () => {
  await setUp();
  const template = {
    name: 'T',
    size: [60, 20],
    alt: 'Bild',
    params: { v: { type: 'number', min: 1, max: 9 } },
    draw: [{ type: 'line', from: [0, 10], to: [60, 10] }],
    answers: [{ type: 'input', id: 'a', label: 'A', at: [10, 4], kind: 'number', answer: 'v * 2' }],
  };
  await storage.writeKidFile(KID, 'tasks.json', [
    task('t-1', {
      kind: 'representation',
      solutions: ['A = 6'],
      representation: { template, values: { v: 3 } } as unknown as Task['representation'],
    }),
  ]);
  const server = new IbisServer(ibisTools);
  await server.start();
  const { host, session } = await practiceWith({ subjectId: 'fr' }, server);
  const { client, call } = await connect(server, session);

  const [listed] = JSON.parse((await call('list_tasks')).text).tasks;
  assert.deepEqual(listed.figure, { params: template.params, values: { v: 3 } });
  const variant = await call('show_variant', {
    baseTaskId: 't-1',
    question: ['Was steht im Kästchen?'],
    values: { v: 4 },
    hint: '',
    explain: '',
  });
  assert.equal(variant.error, false, variant.text);
  assert.deepEqual(JSON.parse(variant.text).solutions, ['A = 8']);

  await client.close();
  host.close();
  await server.stop();
});

test('in maths a variant needs its check, and a mistake gets a diagnosis and a model (MCP)', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'ma', name: 'Mathematik', color: '#1f4fd1', book: '', material: 0 },
  ]);
  await storage.writeKidFile(KID, 'tasks.json', [
    task('m-1', { subject: 'ma', topic: 'Addition', kind: 'number', question: ['27 + 15 = ?'], solutions: ['42'] }),
  ]);
  const server = new IbisServer(ibisTools);
  await server.start();
  const { host, session } = await practiceWith({ subjectId: 'ma' }, server);
  const { client, call } = await connect(server, session);

  const variant = {
    baseTaskId: 'm-1',
    question: ['38 + 25 = ?'],
    solutions: ['63'],
    explain: '',
    hint: ['Zehner', 'Einer'],
  };
  const unchecked = await call('show_variant', variant);
  assert.equal(unchecked.error, true);
  assert.match(unchecked.text, /needs check/);
  assert.equal((await call('show_variant', { ...variant, check: { way: 'reverse', result: '53' } })).error, true);
  assert.equal((await call('show_variant', { ...variant, check: { way: 'reverse', result: '63' } })).error, false);

  await ibis.act(KID, { type: 'answer', text: '53' });
  const saved = await call('record_diagnosis', { label: 'regrouping', step: '8 + 5 = 13, der Zehner fehlt' });
  assert.equal(saved.error, false, saved.text);
  const template = {
    name: 'T',
    size: [60, 20],
    alt: 'Zehner und Einer',
    draw: [{ type: 'circle', center: [9, 9], r: 4 }],
  };
  const shown = await call('show_model', { template, values: {}, caption: 'Zehn Einer sind ein Zehner.' });
  assert.equal(shown.error, false, shown.text);
  assert.equal(session.view().task?.model?.scene.alt, 'Zehner und Einer');

  const note = { misconception: 'Der Übertrag geht vergessen.', question: 'Wohin kommt der neue Zehner?' };
  assert.equal((await call('finish_session', { summary: 'Geübt.', adultNote: note })).error, false);
  assert.ok(!JSON.stringify(session.view()).includes(note.misconception));
  const [last] = await storage.recentSessions(KID, 1);
  assert.deepEqual(last.adultNote, note);
  assert.equal(last.tasks[0].tag, 'Übertrag');

  await client.close();
  host.close();
  await server.stop();
});
