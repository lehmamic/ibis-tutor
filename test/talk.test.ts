import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import { addDays, toDate, today } from '../src/shared/contracts/dates.ts';
import { MemoryLogger } from './fakes/MemoryLogger.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-talk-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const { IbisServer } = await import('../src/main/infrastructure/ibis/IbisServer.ts');
const { ibisTools, mediatorFor, plugInAgent } = await import('../src/main/presentation/compositionRoot.ts');
const { FakeAgent } = await import('./fakes/FakeAgent.ts');
// Why: a job that the tools start must not reach a real agent; the fake answers every call with a failure.
plugInAgent(new FakeAgent());
const { HandOverIbisEventsCommand } = await import('../src/main/application/ibis/commands/HandOverIbisEvents.ts');
const { AnswerIbisFormCommand } = await import('../src/main/application/ibis/commands/AnswerIbisForm.ts');
const { IbisHost } = await import('../src/main/application/conversation/IbisHost.ts');
const conversationPorts = (await import('./helpers/conversationPorts.ts')).fileConversationPorts();
const { addTopic } = await import('./fakes/kidTopics.ts');
const ibis = await import('./helpers/ibis.ts');
const { newLesson } = await import('./fakes/lessons.ts');

const KID = 'kim-talk';
await storage.writeKidFile(KID, 'profile.json', {
  id: KID,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '',
  about: '',
  maxMinutes: 40,
  freeDays: [3, 6],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-01-01',
});
await storage.writeKidFile(KID, 'subjects.json', [
  { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', material: 0 },
]);
await storage.writeKidFile(KID, 'tasks.json', [
  {
    id: 't-1',
    subject: 'fr',
    topic: 'Familie',
    level: 1,
    kind: 'word',
    question: ['Bruder'],
    solutions: ['le frère'],
    explain: '',
    hint: '',
  },
]);
await storage.writeKidFile(KID, 'words.json', [
  { id: 'w-1', subject: 'fr', question: 'die Schwester', answer: 'la sœur' },
]);

const toolLog = new MemoryLogger();
const server = new IbisServer(ibisTools, toolLog);
await server.start();
const pages: string[] = [];
const agent = new FakeAgent();
const toAgent = () => agent.sessions.flatMap((s) => s.sent);
const practiceStart = () =>
  toAgent()
    .filter((t) => t.includes('A new practice session starts'))
    .at(-1)!;
const endTurn = (ok: boolean) => agent.sessions.at(-1)?.job.onTurnEnd(ok, ok ? undefined : 'broken');
let handedOver: Promise<void> = Promise.resolve();
const host = new IbisHost(KID, {
  ...conversationPorts,
  agent,
  push() {},
  openPage: (p, f, target) =>
    pages.push(
      p + (f ? ':' + f : '') + (target ? '>' + [target.subjectId, target.topicId].filter(Boolean).join('/') : ''),
    ),
  server,
  handOver: (events) => (handedOver = mediatorFor('app').send(HandOverIbisEventsCommand, { kidId: KID, events })),
});
host.open('today');
const talk = (host as unknown as { talk: Parameters<typeof server.appTools>[0] }).talk;
const { url, token } = server.appTools(talk);
const headers = { Authorization: 'Bearer ' + token };
const client = new Client({ name: 'test', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  return { error: !!r.isError, text: r.content[0].text, json: () => JSON.parse(r.content[0].text) };
};
const schoolDay = (from: number) => {
  let d = addDays(today(), from);
  while ([3, 6].includes(toDate(d).getDay())) d = addDays(d, 1);
  return d;
};
const finalPassDay = (exam: string) => {
  const dayBefore = addDays(exam, -1);
  return [3, 6].includes(toDate(dayBefore).getDay()) ? addDays(exam, -2) : dayBefore;
};
const finalPass = (exam: string) => ({
  date: finalPassDay(exam),
  minutes: 10,
  kind: 'finalPass',
  title: 'Schlussdurchgang',
});
const freeDay = () => {
  let d = addDays(today(), 1);
  while (toDate(d).getDay() !== 3) d = addDays(d, 1);
  return d;
};

test('talk tools: goals, plan, steps', async () => {
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  for (const n of [
    'add_goal',
    'ask_days',
    'ask_self_rating',
    'update_goal',
    'drop_goal',
    'get_overview',
    'get_topic_state',
    'list_tasks',
    'next_round',
    'note',
    'open_page',
    'plan_goal',
    'propose_method',
    'run_skill_script',
    'say',
    'start_practice',
    'update_step',
  ])
    assert.ok(names.includes(n), n);

  const added = await call('add_goal', {
    title: 'Prüfung Unité 2',
    subject: 'fr',
    kind: 'exam',
    date: addDays(today(), 12),
  });
  assert.equal(added.error, false);
  const goalId = added.json().goal.id;
  const overview = (await call('get_overview')).json();
  assert.equal(overview.goals[0].id, goalId);
  assert.equal(overview.page, 'today');
  const topic = await addTopic(KID, 'fr', 'Unité 2');
  const withTopic = (await call('get_overview')).json().subjects.find((s: { id: string }) => s.id === 'fr');
  assert.deepEqual(
    withTopic.topics,
    [{ id: topic.id, name: 'Unité 2', status: 'active' }],
    'Ibis sees topic ids for start_practice',
  );

  const bad = await call('plan_goal', {
    goalId,
    steps: [{ date: freeDay(), minutes: 15, kind: 'practice', title: 'Üben' }],
  });
  assert.equal(bad.error, true);
  assert.match(bad.text, /free day/);
  const good = await call('plan_goal', {
    goalId,
    steps: [
      { date: schoolDay(1), minutes: 15, kind: 'flashcards', title: 'Wörter', focus: ['Familie'] },
      { date: schoolDay(4), minutes: 20, kind: 'practiceTest', title: 'Probeprüfung' },
      finalPass(addDays(today(), 12)),
    ],
  });
  assert.equal(good.error, false, good.text);
  const stepId = good.json()[1].id;
  assert.equal((await call('update_step', { stepId, medium: 'paper' })).json().medium, 'paper');

  const onTopic = await call('add_goal', {
    title: 'Test Unité 2',
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds: [topic.id] },
  });
  assert.equal(onTopic.error, false);
  const topicGoal = onTopic.json().goal;
  assert.deepEqual(topicGoal.scope.topicIds, [topic.id]);
  assert.ok(
    onTopic.json().steps.every((s: { topicId?: string }) => s.topicId === topic.id),
    "the fixed rule puts the goal's only topic on every step",
  );
  const wrong = await call('add_goal', { title: 'X', subject: 'fr', kind: 'topic', scope: { topicIds: ['tp-gone'] } });
  assert.equal(wrong.error, true);
  assert.match(wrong.text, /Unknown topic tp-gone.*get_overview/, 'Ibis hears which id is wrong');
  const unknown = await call('plan_goal', {
    goalId: topicGoal.id,
    steps: [{ date: schoolDay(2), minutes: 10, kind: 'practice', title: 'Üben', topicId: 'tp-gone' }],
  });
  assert.equal(unknown.error, true);
  assert.match(unknown.text, /Unknown topic/);
  const planned = await call('plan_goal', {
    goalId: topicGoal.id,
    steps: [
      { date: schoolDay(2), minutes: 10, kind: 'practice', title: 'Üben', topicId: topic.id },
      { date: schoolDay(5), minutes: 10, kind: 'review', title: 'Alles' },
    ],
  });
  assert.deepEqual(
    planned.json().map((s: { topicId?: string }) => s.topicId),
    [topic.id, undefined],
  );
  const seen = (await call('get_overview')).json().goals.find((g: { id: string }) => g.id === topicGoal.id);
  assert.deepEqual(seen.topicIds, [topic.id]);
  assert.equal(
    seen.next.find((s: { topicId?: string }) => s.topicId)?.topicId,
    topic.id,
    'Ibis sees the topic of each step',
  );
  assert.deepEqual(
    (await call('update_goal', { goalId: topicGoal.id, scope: { topicIds: [] } })).json().scope.topicIds,
    [],
  );
  assert.ok(
    (await storage.readKidFile(KID, 'plan.json', []))
      .filter((s) => s.goalId === topicGoal.id && s.status === 'open')
      .every((s) => !s.topicId),
    'open steps lose a topic the goal no longer has',
  );

  assert.equal((await call('list_tasks', { subjectId: 'fr' })).json().tasks[0].id, 't-1');
  const typo = await call('list_tasks', { subjectId: 'fr', topicId: 'tp-typo' });
  assert.ok(
    typo.error && /Unknown topic tp-typo for subject fr/.test(typo.text),
    'a wrong topic id is an error, not an empty list',
  );
  assert.deepEqual(
    (await call('next_round', { subjectId: 'fr' }))
      .json()
      .items.map((x: Record<string, string>) => x.wordId ?? x.taskId),
    ['w-1', 't-1'],
  );
  const [state] = (await call('get_topic_state', { topicId: topic.id })).json();
  assert.deepEqual([state.topicId, state.phase, state.label], [topic.id, 'overview', 'Überblick']);
  assert.equal((await call('get_topic_state', {})).error, true);
  assert.match((await call('propose_method', { topicId: topic.id, method: 'flashcards' })).text, /Karteikasten/);
  const workspace = (await call('get_workspace', { subjectId: 'fr' })).json();
  assert.deepEqual(workspace.methods, [
    { id: 'flashcards', name: 'Karteikasten', kind: 'rounds' },
    { id: 'lesson', name: 'Lektion', kind: 'teaching' },
  ]);
  assert.equal(workspace.topics.find((t: { id: string }) => t.id === topic.id).method, 'flashcards');
  assert.deepEqual(
    (await call('list_tasks', { subjectId: 'fr', topicId: topic.id })).json().tasks,
    [],
    't-1 has no topic',
  );
  const topicStep = (await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.goalId === topicGoal.id)!;
  assert.deepEqual(
    (await call('list_tasks', { subjectId: 'fr', stepId: topicStep.id })).json().tasks.map((t: { id: string }) => t.id),
    ['t-1'],
  );
  assert.deepEqual(
    (await call('next_round', { subjectId: 'fr', stepId: topicStep.id }))
      .json()
      .items.map((x: Record<string, string>) => x.wordId ?? x.taskId),
    ['w-1', 't-1'],
  );
  assert.match(
    (await call('next_round', { subjectId: 'fr', stepId: 's-gone' })).text,
    /Unknown step s-gone for subject fr/,
  );
});

test('the events of an overview stay until the turn that got them ended well', async () => {
  const event = { at: '2026-12-07T09:00:00.000Z', text: 'Kid added homework by hand' };
  await fs.appendFile(path.join(storage.kidFolder(KID), 'events.jsonl'), JSON.stringify(event) + '\n');
  const newEvents = async (): Promise<string[]> => (await call('get_overview')).json().newEvents;
  assert.ok((await newEvents()).includes(event.text));
  assert.ok((await newEvents()).includes(event.text), 'shown again while the turn runs');
  endTurn(true);
  await handedOver;
  assert.ok(!(await newEvents()).includes(event.text));
  endTurn(true);
  await handedOver;
});

test('the talk tools show the types of the command shapes to Claude', async () => {
  const tools = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t.inputSchema]));
  const props = (name: string) => tools[name].properties as Record<string, Record<string, unknown>>;
  assert.equal(props('add_goal').title.type, 'string');
  assert.deepEqual(props('add_goal').kind.enum, ['exam', 'topic']);
  const scope = props('add_goal').scope as { properties: Record<string, Record<string, unknown>> };
  assert.equal(scope.properties.topicIds.maxItems, 20);
  assert.equal((scope.properties.limit as { properties: Record<string, unknown> }).properties.text !== undefined, true);
  assert.equal(props('resolve_scope').subjectId.type, 'string');
  const step = (props('plan_goal').steps.items as { properties: Record<string, { enum?: string[] }> }).properties;
  assert.deepEqual(step.kind.enum, [
    'practice',
    'flashcards',
    'worksheet',
    'practiceTest',
    'review',
    'finalPass',
    'homework',
    'lesson',
  ]);
  assert.equal(props('plan_goal').steps.maxItems, 30);
  assert.equal(props('resolve_unsure').n.type, 'integer');
  assert.ok(!('token' in props('add_goal')) && !('kidId' in props('add_goal')), 'the app adds kid and token');
  assert.deepEqual([...(tools.add_goal.required ?? [])].sort(), ['kind', 'subject', 'title']);
  assert.deepEqual(tools.update_step.required, ['stepId']);
  const stepRequired = (props('plan_goal').steps.items as { required: string[] }).required;
  assert.deepEqual([...stepRequired].sort(), ['date', 'kind', 'minutes', 'title']);
});

test('the talk tools show Claude the limits that the schemas check', async () => {
  const tools = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t.inputSchema]));
  const props = (name: string) => tools[name].properties as Record<string, Record<string, unknown>>;
  assert.equal(props('say').text.maxLength, 500);
  assert.equal(props('say').text.minLength, 1);
  assert.equal(props('say').options.maxItems, 4);
  assert.deepEqual(tools.say.required, ['text']);
  assert.equal(props('note').text.maxLength, 500);
  assert.deepEqual(props('open_page').page.enum, [
    'today',
    'plan',
    'practice',
    'material',
    'subjects',
    'subject',
    'topic',
    'glossary',
    'reference',
  ]);
  assert.equal(props('open_page').focus.maxLength, 60);
  assert.equal(props('open_page').subjectId.maxLength, 20);
  assert.equal(props('open_page').topicId.maxLength, 60);
  assert.equal(props('ask_days').to.format, 'date');
  const step = (props('plan_goal').steps.items as { properties: Record<string, Record<string, unknown>> }).properties;
  assert.equal(step.minutes.minimum, 5);
  assert.equal(step.minutes.maximum, 60);
  assert.equal(step.focus.maxItems, 5);
  assert.equal(props('list_tasks').limit.maximum, 60);
  assert.equal(props('list_tasks').limit.default, 30);
  assert.equal(props('next_round').limit.maximum, 60);
  assert.equal(props('next_round').minutes.maximum, 120);
  assert.equal(props('create_worksheet').count.maximum, 60);
});

test('a talk tool refuses a wrong argument instead of guessing', async () => {
  const before = await storage.readKidFile(KID, 'goals.json', []);
  const wrongKind = await call('add_goal', { title: 'Wörter', subject: 'fr', kind: 'Exam' });
  assert.equal(wrongKind.error, true);
  assert.match(wrongKind.text, /kind/);
  assert.equal((await call('add_goal', { title: 'Wörter', kind: 'topic' })).error, true);
  assert.equal((await call('drop_goal', {})).error, true);
  assert.deepEqual(await storage.readKidFile(KID, 'goals.json', []), before);
});

test('a talk that has ended can no longer change goals', async () => {
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { AddGoalCommand } = await import('../src/main/application/goals/commands/AddGoal.ts');
  const before = await storage.readKidFile(KID, 'goals.json', []);
  const goal = { kidId: KID, token: talk.token, title: 'Zu spät', subject: 'fr', kind: 'topic' } as const;
  server.remove(talk);
  try {
    await assert.rejects(mediatorFor('ibis').send(AddGoalCommand, goal), /conversation has ended/);
    await assert.rejects(mediatorFor('ibis').send(AddGoalCommand, { ...goal, token: undefined }), /has ended/);
  } finally {
    server.add(talk);
  }
  await assert.rejects(
    mediatorFor('ibis').send(AddGoalCommand, { ...goal, kidId: 'someone-else' }),
    /conversation has ended/,
  );
  assert.deepEqual(await storage.readKidFile(KID, 'goals.json', []), before);
  assert.equal((await call('add_goal', { title: 'Mit Token', subject: 'fr', kind: 'topic' })).error, false);
});

test('talk tools: a free worksheet for a goal keeps its goal and focus', async () => {
  await storage.writeKidFile(
    KID,
    'tasks.json',
    Array.from({ length: 6 }, (_, i) => ({
      id: 'f-' + i,
      subject: 'fr',
      topic: 'Familie',
      level: 1,
      kind: 'word',
      question: ['Wort ' + i],
      solutions: ['mot ' + i],
      explain: '',
      hint: '',
    })),
  );
  const goalId = (await call('add_goal', { title: 'Thema Familie', subject: 'fr', kind: 'topic' })).json().goal.id;
  const made = await call('create_worksheet', {
    goalId,
    subject: 'fr',
    focus: ['Familie'],
    title: 'Familie',
    count: 4,
  });
  assert.equal(made.error, false, made.text);
  const sheet = (await call('list_worksheets')).json().find((w: { id: string }) => w.id === made.json().id);
  assert.equal(sheet.goalId, goalId);
  assert.deepEqual(sheet.focus, ['Familie']);
  assert.equal(sheet.stepId, undefined);
  const round = await call('next_round', { subjectId: 'fr', goalId, for: 'sheet', limit: 4 });
  assert.equal(round.error, false, round.text);
  const base = round.json().items.find((x: { taskId?: string }) => x.taskId).taskId;
  const variant = { baseTaskId: base, question: ['Wort 9'], solutions: ['mot 9'], explain: '', hint: '' };
  const varied = await call('create_worksheet', { goalId, subject: 'fr', count: 4, variants: [variant] });
  assert.equal(varied.error, false, varied.text);
  assert.equal((await call('next_round', { subjectId: 'fr', goalId, for: 'quiz' })).error, true);
});

test('talk tools: a maths variant on a worksheet needs its check', async () => {
  const before = await storage.readKidFile(KID, 'tasks.json', []);
  const subjects = await storage.readKidFile(KID, 'subjects.json', []);
  await storage.writeKidFile(KID, 'subjects.json', [
    ...subjects,
    { id: 'ma', name: 'Mathematik', color: '#1f4fd1', book: '', material: 0 },
  ]);
  await storage.writeKidFile(
    KID,
    'tasks.json',
    Array.from({ length: 4 }, (_, i) => ({
      id: 'm-' + i,
      subject: 'ma',
      topic: 'Addition',
      level: 1,
      kind: 'number',
      question: [`${i} + 2 = ?`],
      solutions: [String(i + 2)],
      explain: '',
      hint: '',
    })),
  );
  const variant = { baseTaskId: 'm-0', question: ['7 + 2 = ?'], solutions: ['9'], explain: '', hint: '' };
  const sheet = { subject: 'ma', title: 'Addition', count: 4 };
  const unchecked = await call('create_worksheet', { ...sheet, variants: [variant] });
  assert.equal(unchecked.error, true);
  assert.match(unchecked.text, /needs check/);
  const checked = { ...variant, check: { way: 'reverse', result: '9' } };
  const made = await call('create_worksheet', { ...sheet, variants: [checked] });
  assert.equal(made.error, false, made.text);
  await storage.writeKidFile(KID, 'subjects.json', subjects);
  await storage.writeKidFile(KID, 'tasks.json', before);
});

test('talk tools: say, note and pages are checked', async () => {
  assert.equal(
    (await call('say', { text: 'Wollen wir planen?', options: ['Zusammen planen', 'Mach du'] })).error,
    false,
  );
  assert.deepEqual(host.view().messages.at(-1)?.options, ['Zusammen planen', 'Mach du']);
  assert.equal((await call('say', { text: 'x', options: ['1', '2', '3', '4', '5'] })).error, true);
  assert.equal((await call('say', { text: 'x', options: '["Ja","Nein"]' })).error, true, 'options must be a list');
  assert.equal((await call('open_page', { page: 'secret' })).error, true);
  assert.equal((await call('open_page', { page: 'plan', focus: 's-1' })).error, false);
  assert.equal((await call('open_page', { page: 'glossary', subjectId: 'fr' })).error, false);
  assert.equal((await call('open_page', { page: 'topic', subjectId: 'fr' })).error, true, 'a topic page needs its id');
  assert.deepEqual(pages, ['plan:s-1', 'glossary:glossary>fr']);
  assert.equal((await call('note', { text: 'Prüfung geplant, Kim will Wörter zuerst.' })).error, false);
  const journal = await fs.readFile(path.join(storage.kidFolder(KID), 'journal.jsonl'), 'utf8');
  assert.match(journal, /Wörter zuerst/);
});

test('planning together: forms for time per day and for the topics', async () => {
  await storage.writeKidFile(KID, 'topics.json', [
    ...(await storage.readKidFile(KID, 'topics.json', [])),
    { id: 'tp-fam', subject: 'fr', name: 'Wörter Familie', status: 'active', created: '' },
    { id: 'tp-mon', subject: 'fr', name: 'mon, ma, mes', status: 'active', created: '' },
  ]);
  const goal = (
    await call('add_goal', {
      title: 'Test Unité 2',
      subject: 'fr',
      kind: 'exam',
      date: addDays(today(), 6),
      scope: { topicIds: ['tp-fam', 'tp-mon'] },
    })
  ).json().goal;
  const asked = await call('ask_days', { goalId: goal.id, text: 'Bis Montag sind es 6 Tage. Wann hast du Zeit?' });
  assert.equal(asked.error, false);
  const form = host.view().messages.at(-1)!.form!;
  assert.equal(form.kind, 'days');
  if (form.kind !== 'days') return;
  assert.ok(form.days.length >= 1 && form.days.every((d) => d.date >= today() && d.date < goal.targetDate));
  assert.equal(form.max, 40);
  const day = form.days.find((d) => !d.free)!.date;
  await ibis.answerForm(KID, { kind: 'days', days: { [day]: 0 } });
  assert.deepEqual(await storage.readKidFile(KID, 'days.json', {}), { [day]: 0 });
  assert.equal(host.view().messages.find((m) => m.form?.kind === 'days')?.form?.answered !== undefined, true);
  const sent = host as unknown as { talk: { lastSent?: string } };
  assert.ok(sent);

  assert.equal((await call('ask_self_rating', { goalId: goal.id, text: 'Was kannst du schon?' })).error, false);
  await ibis.answerForm(KID, { kind: 'topics', levels: { 'tp-fam': 'known', 'tp-mon': 'new' } });
  const rated = await storage.readKidFile(KID, 'ratings.json', {});
  assert.deepEqual(rated, {
    'tp-fam': { level: 'known', date: today() },
    'tp-mon': { level: 'new', date: today() },
  });
  assert.equal(
    (await storage.readKidFile(KID, 'goals.json', [])).some((g) => 'topicLevels' in g),
    false,
    'the goal keeps no rating',
  );
  assert.equal((await call('ask_self_rating', { goalId: 'nope', text: '?' })).error, true);

  const before = await storage.readKidFile(KID, 'topics.json', []);
  await storage.writeKidFile(KID, 'topics.json', [
    ...before,
    { id: 'tp-x', subject: 'fr', name: 'Familie', status: 'active', created: '' },
    { id: 'tp-y', subject: 'fr', name: 'Familie neu', status: 'active', created: '' },
  ]);
  const g2 = (
    await call('add_goal', { title: 'Test', subject: 'fr', kind: 'topic', scope: { topicIds: ['tp-x'] } })
  ).json().goal;
  assert.equal((await call('ask_self_rating', { goalId: g2.id, text: 'Was kannst du schon?' })).error, false);
  await storage.writeKidFile(KID, 'topics.json', [
    ...before,
    { id: 'tp-x', subject: 'fr', name: 'Familie', status: 'active', created: '', mergedInto: 'tp-y' },
    { id: 'tp-y', subject: 'fr', name: 'Familie neu', status: 'active', created: '' },
  ]);
  await ibis.answerForm(KID, { kind: 'topics', levels: { 'tp-x': 'new' } });
  assert.deepEqual((await storage.readKidFile(KID, 'ratings.json', {}))['tp-y'], { level: 'new', date: today() });
  assert.match(
    host
      .view()
      .messages.filter((m) => m.from === 'kid')
      .at(-1)!.text,
    /Familie: neu/,
  );
  await storage.writeKidFile(KID, 'topics.json', before);
  await storage.writeKidFile(KID, 'days.json', {});
});

test('talk tools: the subject workspace (mission, records, glossary, sources, gaps, notes)', async () => {
  const names = (await client.listTools()).tools.map((t) => t.name);
  for (const n of [
    'get_workspace',
    'propose_mission',
    'list_learning_records',
    'add_learning_record',
    'list_glossary',
    'add_term',
    'update_term',
    'list_sources',
    'annotate_source',
    'note_gap',
    'request_source_search',
    'add_note',
    'update_note',
  ])
    assert.ok(names.includes(n), n);

  const proposed = await call('propose_mission', { subjectId: 'fr', why: 'Ferien in Paris.', success: ['Bestellen.'] });
  assert.equal(proposed.error, false, proposed.text);
  await mediatorFor('kid').send(AnswerIbisFormCommand, { kidId: KID, answer: { kind: 'mission', choice: 'yes' } });
  const workspace = (await call('get_workspace', { subjectId: 'fr' })).json();
  assert.equal(workspace.mission.why, 'Ferien in Paris.');
  assert.deepEqual(workspace.frame, { maxMinutes: 40, freeDays: [3, 6], book: '' });

  assert.equal(
    (await call('add_learning_record', { subjectId: 'fr', kind: 'understood', title: 'Begleiter', text: 'Kennt le.' }))
      .text,
    'Saved as LR-0001.',
  );
  const saved = toolLog.at('info').find((e) => e.fields?.tool === 'add_learning_record')!.fields!;
  assert.deepEqual([saved.access, saved.ok, saved.kid], ['write', true, KID]);
  assert.match(String(saved.filesWritten), /records\.json/);
  assert.equal(saved.correlationId, talk.id);
  assert.ok(!JSON.stringify(toolLog.at('info')).includes('Kennt le'));
  assert.deepEqual(
    (await call('list_learning_records', { subjectId: 'fr' })).json().map((r: { id: string }) => r.id),
    ['LR-0001'],
  );

  const term = (
    await call('add_term', {
      subjectId: 'fr',
      term: 'Begleiter',
      definition: 'Steht vor dem Nomen.',
      evidence: 'Hat le erklärt.',
    })
  ).json();
  assert.match(
    (await call('add_term', { subjectId: 'fr', term: 'die Schwester', definition: 'x', evidence: 'y' })).text,
    /Voci/,
  );
  assert.equal((await call('update_term', { termId: term.id, avoid: ['Artikelwort'] })).json().avoid[0], 'Artikelwort');
  assert.equal((await call('list_glossary', { subjectId: 'fr' })).json().length, 1);

  assert.equal((await call('note_gap', { subjectId: 'fr', text: 'Uhrzeit' })).error, false);
  const sources = (await call('list_sources', { subjectId: 'fr' })).json();
  assert.ok(sources.gaps.some((g: { text: string; reported: boolean }) => g.text === 'Uhrzeit' && g.reported));
  assert.match((await call('annotate_source', { materialId: 'm-x', purpose: 'Voci' })).text, /only approved material/);

  const note = (await call('add_note', { text: 'Mag Lieder.' })).json();
  assert.equal((await call('update_note', { noteId: note.id, text: 'Mag Reime.' })).json().text, 'Mag Reime.');
  const overview = (await call('get_overview')).json();
  assert.equal(overview.subjects.find((s: { id: string }) => s.id === 'fr').mission, 'Ferien in Paris.');
  assert.equal((await storage.readKidFile(KID, 'records.json', [])).length, 1);
  assert.equal((await storage.readKidFile(KID, 'notes.json', [])).length, 1);
});

test('an exam with a limit: resolve_scope shows it, add_goal saves it, lists stay inside it', async () => {
  const [words, tasks, topics, goals, plan, days] = await Promise.all([
    storage.readKidFile(KID, 'words.json', []),
    storage.readKidFile(KID, 'tasks.json', []),
    storage.readKidFile(KID, 'topics.json', []),
    storage.readKidFile(KID, 'goals.json', []),
    storage.readKidFile(KID, 'plan.json', []),
    storage.readKidFile(KID, 'days.json', {}),
  ]);
  await storage.writeKidFile(KID, 'plan.json', []);
  await storage.writeKidFile(KID, 'days.json', {});
  await storage.writeKidFile(KID, 'topics.json', [
    ...topics,
    { id: 'tp-voc', subject: 'fr', name: 'Unité 5', status: 'active', created: '' },
  ]);
  await storage.writeKidFile(KID, 'material.json', [
    { id: 'm-72', source: 'file', files: ['a.jpg'], jobId: 'job-72', created: '' },
    { id: 'm-80', source: 'file', files: ['b.jpg'], jobId: 'job-80', created: '' },
  ]);
  const approved = (id: string, title: string) =>
    fs.writeFile(
      path.join(storage.kidFolder(KID), 'inbox', id + '.json'),
      JSON.stringify({
        id,
        kind: 'material',
        status: 'approved',
        subjectId: 'fr',
        topicId: 'tp-voc',
        title,
        file: '',
        created: '2026-12-01T08:00:00.000Z',
      }),
    );
  await fs.mkdir(path.join(storage.kidFolder(KID), 'inbox'), { recursive: true });
  await approved('job-72', 'Vocabulaire S. 72/73');
  await approved('job-80', 'Grammaire S. 80');
  const word = (id: string) => ({ id, subject: 'fr', question: id, answer: id, materialId: 'm-72', topicId: 'tp-voc' });
  await storage.writeKidFile(KID, 'words.json', [...words, word('w-72a'), word('w-72b')]);
  await storage.writeKidFile(KID, 'tasks.json', [
    ...tasks,
    { ...tasks[0], id: 't-80', materialId: 'm-80', topicId: 'tp-voc', topic: 'Verbes' },
  ]);

  const limit = { text: 'nur Voci S. 72–73', kinds: ['words'], materialIds: ['m-72'] };
  const resolved = await call('resolve_scope', { subjectId: 'fr', scope: { topicIds: ['tp-voc'], limit } });
  assert.equal(resolved.error, false, resolved.text);
  const r = resolved.json();
  assert.deepEqual([r.words, r.tasks, r.materials[0].title], [2, 0, 'Vocabulaire S. 72/73']);
  assert.deepEqual(r.candidates.materials.map((m: { materialId: string }) => m.materialId).sort(), ['m-72', 'm-80']);
  const gap = await call('add_goal', {
    title: 'Voci',
    subject: 'fr',
    kind: 'exam',
    date: addDays(today(), 5),
    scope: { topicIds: ['tp-voc'], limit: { text: 'S. 74', tags: ['Couleurs'] } },
  });
  assert.equal(gap.error, true);
  assert.match(gap.text, /note_gap/);

  const added = await call('add_goal', {
    title: 'Voci-Test',
    subject: 'fr',
    kind: 'exam',
    date: addDays(today(), 5),
    aim: 'Ich kann alle 2 Wörter von S. 72–73.',
    scope: { topicIds: ['tp-voc'], limit },
  });
  assert.equal(added.error, false, added.text);
  const goal = added.json().goal;
  assert.deepEqual(
    (await call('next_round', { subjectId: 'fr', goalId: goal.id }))
      .json()
      .items.map((x: { wordId: string }) => x.wordId),
    ['w-72a', 'w-72b'],
  );
  assert.deepEqual((await call('list_tasks', { subjectId: 'fr', goalId: goal.id })).json().tasks, []);
  const planned = await call('plan_goal', {
    goalId: goal.id,
    steps: [
      { date: schoolDay(1), minutes: 5, kind: 'practice', title: 'Voci', topicId: 'tp-voc' },
      finalPass(addDays(today(), 5)),
    ],
  });
  assert.equal(planned.error, false, planned.text);
  const [step] = planned.json();
  assert.deepEqual((await call('list_tasks', { subjectId: 'fr', stepId: step.id })).json().tasks, []);
  const seen = (await call('get_overview')).json().goals.find((g: { id: string }) => g.id === goal.id);
  assert.deepEqual([seen.aim, seen.limit], ['Ich kann alle 2 Wörter von S. 72–73.', { text: limit.text, open: false }]);

  await storage.writeKidFile(KID, 'words.json', words);
  await storage.writeKidFile(KID, 'tasks.json', tasks);
  await storage.writeKidFile(KID, 'topics.json', topics);
  await storage.writeKidFile(KID, 'goals.json', goals);
  await storage.writeKidFile(KID, 'plan.json', plan);
  await storage.writeKidFile(KID, 'days.json', days);
});

test('talk tools: material text goes to a job, an unsure worksheet item needs a checked sheet', async () => {
  const sent = await call('add_material_text', { text: 'Dezimalzahlen: Zehntel und Hundertstel' });
  assert.equal(sent.error, false, sent.text);
  assert.match(sent.text, /^Sent\./);
  const material = await storage.readKidFile(KID, 'material.json', []);
  assert.ok(material.some((m) => m.text === 'Dezimalzahlen: Zehntel und Hundertstel'));

  const unsure = await call('resolve_unsure', { worksheetId: 'ws-none', n: 1, correct: true });
  assert.equal(unsure.error, true);
  assert.match(unsure.text, /Unknown or unchecked worksheet: ws-none/);
});

test('talk tools: a homework photo is read without solutions, and refused when there is none', async () => {
  const none = await call('get_photo_reading');
  assert.equal(none.error, true);
  assert.match(none.text, /no homework photo/);
  await storage.writeJson(path.join(storage.kidFolder(KID), 'inbox', 'job-hw.json'), {
    id: 'job-hw',
    kind: 'photo-reading',
    file: '',
    subjectId: '',
    subject: '',
    title: 'Blatt 3',
    status: 'waiting',
    created: new Date().toISOString(),
    homework: { ask: 'Nummer 1', reading: { tasks: [{ n: '1', question: '3 + 4 =', reading: 'clear' }] } },
  });
  const read = await call('get_photo_reading');
  assert.equal(read.error, false, read.text);
  assert.deepEqual(read.json().tasks, [{ n: '1', question: '3 + 4 =', reading: 'clear' }]);
  await fs.rm(path.join(storage.kidFolder(KID), 'inbox', 'job-hw.json'));
});

test('talk tools: a search for sources goes to a background job; an unknown subject is refused', async () => {
  const sent = await call('request_source_search', { subjectId: 'fr', gap: 'Wie man die Uhrzeit sagt' });
  assert.equal(sent.error, false, sent.text);
  assert.match(sent.text, /^Search started\./);
  const inbox = await fs.readdir(path.join(storage.kidFolder(KID), 'inbox'));
  const jobs = await Promise.all(
    inbox.map(async (n) => JSON.parse(await fs.readFile(path.join(storage.kidFolder(KID), 'inbox', n), 'utf8'))),
  );
  assert.ok(jobs.some((j) => j.kind === 'source-search' && j.search.gap === 'Wie man die Uhrzeit sagt'));

  const unknown = await call('request_source_search', { subjectId: 'xx', gap: 'Brüche' });
  assert.equal(unknown.error, true);
  assert.match(unknown.text, /Unknown subject/);
});

test('talk tools: lessons are listed, shown on their page and requested only with approved material', async () => {
  const names = (await client.listTools()).tools.map((t) => t.name);
  for (const n of ['list_lessons', 'request_lesson', 'show_lesson']) assert.ok(names.includes(n), n);
  const before = await storage.readKidFile(KID, 'topics.json', []);
  await storage.writeKidFile(KID, 'topics.json', [
    ...before,
    { id: 'tp-l', subject: 'fr', name: 'Familie', status: 'active', created: '2026-12-01' },
  ]);
  await storage.writeKidFile(KID, 'lessons.json', [
    { ...newLesson('ls-1', { topicId: 'tp-l' }), status: 'ready', progress: { solved: [] } },
  ]);

  const listed = await call('list_lessons', { topicId: 'tp-l' });
  assert.equal(listed.error, false, listed.text);
  assert.deepEqual(
    listed.json().map((l: { id: string; status: string }) => [l.id, l.status]),
    [['ls-1', 'ready']],
  );
  const shown = await call('show_lesson', { lessonId: 'ls-1' });
  assert.equal(shown.error, false, shown.text);
  assert.equal(pages.at(-1), 'lesson:ls-1');
  assert.match(shown.text, /never skip/);
  assert.equal((await call('show_lesson', { lessonId: 'ls-9' })).error, true);

  const requested = await call('request_lesson', {
    topicId: 'tp-l',
    objective: 'Ich kann die Familie benennen.',
    reason: 'Das Thema ist neu.',
  });
  assert.equal(requested.error, true);
  assert.match(requested.text, /no approved source/);

  await storage.writeKidFile(KID, 'lessons.json', []);
  await storage.writeKidFile(KID, 'topics.json', before);
});

test('talk tools: a reference sheet is requested only with approved material and opened on its page', async () => {
  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.ok(names.includes('request_reference'));
  const before = await storage.readKidFile(KID, 'topics.json', []);
  await storage.writeKidFile(KID, 'topics.json', [
    ...before,
    { id: 'tp-r', subject: 'fr', name: 'Familie', status: 'active', created: '2026-12-01' },
  ]);
  const requested = await call('request_reference', { topicId: 'tp-r', reason: 'Das Thema ist neu.' });
  assert.equal(requested.error, true);
  assert.match(requested.text, /no approved source/);
  assert.equal((await call('request_reference', { topicId: 'tp-r' })).error, true);
  const opened = await call('open_page', { page: 'reference', topicId: 'tp-r' });
  assert.equal(opened.error, false, opened.text);
  assert.equal(pages.at(-1), 'reference>fr/tp-r');
  await storage.writeKidFile(KID, 'topics.json', before);
});

test('start_practice hands the panel to the practice, also for one topic', async () => {
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-a', subject: 'fr', name: 'Unité 2', status: 'active', created: '2026-12-01' },
  ]);
  assert.equal((await call('start_practice', { topicId: 'tp-gone' })).error, true);
  await storage.writeKidFile(KID, 'words.json', [
    { id: 'w-t', subject: 'fr', question: 'die Mutter', answer: 'la mère', topicId: 'tp-a' },
  ]);
  assert.equal((await call('start_practice', { topicId: 'tp-a' })).error, false);
  assert.equal(host.view().owner, 'practice');
  assert.equal(host.view().practice?.topicId, 'tp-a');
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-a', subject: 'fr', name: 'Unité 2', status: 'active', created: '2026-12-01' },
    { id: 'tp-e', subject: 'fr', name: 'Leer', status: 'active', created: '2026-12-01' },
  ]);
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-t',
      subject: 'fr',
      date: today(),
      minutes: 10,
      kind: 'practice',
      title: 'Üben',
      focus: [],
      topicId: 'tp-a',
      status: 'open',
    },
    {
      id: 's-e',
      subject: 'fr',
      date: today(),
      minutes: 10,
      kind: 'practice',
      title: 'Leer',
      focus: [],
      topicId: 'tp-e',
      status: 'open',
    },
  ]);
  await ibis.startPractice(KID, { stepId: 's-t' });
  assert.equal(host.view().practice?.topicId, 'tp-a');
  await assert.rejects(ibis.startPractice(KID, { stepId: 's-e' }), /Zu «Leer» gibt es noch nichts zum Üben/);
  await ibis.startPractice(KID, { stepId: 's-e', wholeSubject: true });
  assert.equal(host.view().practice?.topicId, undefined);
  assert.match(practiceStart(), /whole subject this once/);
  assert.doesNotMatch(practiceStart(), /Only the topics/);
  assert.deepEqual(
    JSON.parse(JSON.stringify(host.view().practice?.again)),
    { stepId: 's-e', mode: 'learn', wholeSubject: true },
    '«Nochmals versuchen» starts it the same way, as the window sent it',
  );
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-t',
      title: 'Test',
      subject: 'fr',
      kind: 'topic',
      scope: { topicIds: ['tp-a'] },
      status: 'active',
      created: '',
    },
    { id: 'g-w', title: 'Alles', subject: 'fr', kind: 'topic', scope: { topicIds: [] }, status: 'active', created: '' },
    { id: 'g-x', title: 'Weg', subject: 'fr', kind: 'topic', scope: { topicIds: [] }, status: 'dropped', created: '' },
    {
      id: 'g-l',
      title: 'Eingegrenzt',
      subject: 'fr',
      kind: 'exam',
      scope: { topicIds: [], limit: { text: 'nur S. 12', materialIds: ['m-gone'] } },
      status: 'active',
      created: '',
    },
  ]);
  await ibis.startPractice(KID, { goalId: 'g-t' });
  assert.equal(host.view().practice?.topicId, 'tp-a');
  await ibis.startPractice(KID, { goalId: 'g-w' });
  assert.equal(host.view().practice?.topicId, undefined);
  await assert.rejects(ibis.startPractice(KID, { goalId: 'g-x' }), /Ziel gibt es nicht mehr/);
  await assert.rejects(
    ibis.startPractice(KID, { goalId: 'g-l' }),
    /Mit der Eingrenzung dieses Ziels gibt es noch nichts zum Üben/,
  );
  await assert.rejects(ibis.startPractice(KID, { goalId: 'g-t', subjectId: 'ma' }), /anderen Fach/);
  await ibis.startPractice(KID, { goalId: 'g-x', topicId: 'tp-a' });
  assert.equal(host.view().practice?.topicId, 'tp-a');
  assert.match(practiceStart(), /Only the topics "Unité 2"/);
  assert.doesNotMatch(practiceStart(), /learning goal/);
  assert.match(practiceStart(), /Planned: about \d+ items in \d+ minutes/);
  await client.close();
  host.close();
  server.stop();
});
