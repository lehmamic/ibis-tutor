// goals.test.ts – Learning goals, the saved plan and the exams and homework from appointments.json.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { addDays, toDate, today } from '../src/shared/contracts/dates.ts';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-goals-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const goals = await import('./helpers/goals.ts');
const learning = {
  ...(await import('../src/main/infrastructure/events/eventFile.ts')),
  ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
  ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
  ...(await import('../src/main/infrastructure/system/ids.ts')),
};

const KID = 'kim-goals';
const now = today();
// a school day (not Wednesday or Saturday) a few days from now
const schoolDay = (from: number) => {
  let d = addDays(now, from);
  while ([3, 6].includes(toDate(d).getDay())) d = addDays(d, 1);
  return d;
};

async function setUp() {
  await storage.writeKidFile(KID, 'profile.json', {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '',
    goal: '',
    maxMinutes: 40,
    freeDays: [3, 6],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: [], material: 0 },
  ]);
  await storage.writeKidFile(KID, 'appointments.json', []);
  await storage.writeKidFile(KID, 'goals.json', []);
  await storage.writeKidFile(KID, 'plan.json', []);
  await learning.takeEvents(KID);
}

test('an exam goal added by the kid gets an appointment, a first plan and an event', async () => {
  await setUp();
  const date = addDays(now, 10);
  const { goal, steps } = await goals.addGoal(
    KID,
    { title: 'Prüfung Unité 2', subject: 'fr', kind: 'exam', date },
    'kid',
  );
  const appointments = await storage.readKidFile(KID, 'appointments.json', []);
  assert.equal(appointments.length, 1);
  assert.equal(appointments[0].id, goal.appointmentId);
  assert.equal(appointments[0].date, date);
  assert.ok(steps.length >= 3);
  assert.equal((await storage.readKidFile(KID, 'plan.json', [])).length, steps.length);
  assert.match((await learning.takeEvents(KID))[0].text, /Kid added goal "Prüfung Unité 2"/);
  // Ibis adding a goal is no news for Ibis
  await goals.addGoal(KID, { title: 'Dezimalzahlen', subject: 'fr', kind: 'topic' }, 'ibis');
  assert.deepEqual(await learning.takeEvents(KID), []);
});

test('planGoal checks the rules and keeps done steps', async () => {
  await setUp();
  const { goal, steps } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: addDays(now, 12) },
    'ibis',
  );
  await goals.updateStep(KID, steps[0].id, { status: 'done', result: { right: 4, total: 5 } }, 'app');
  let wednesday = addDays(now, 1);
  while (toDate(wednesday).getDay() !== 3) wednesday = addDays(wednesday, 1);
  await assert.rejects(
    goals.planGoal(KID, goal.id, [{ date: wednesday, minutes: 15, kind: 'practice', title: 'Üben', focus: [] }]),
    /free day/,
  );
  const planned = await goals.planGoal(KID, goal.id, [
    { date: schoolDay(2), minutes: 20, kind: 'practice', title: 'Wörter', focus: ['Familie'] },
  ]);
  assert.equal(planned.length, 1);
  const plan = await storage.readKidFile(KID, 'plan.json', []);
  assert.equal(plan.filter((s) => s.goalId === goal.id).length, 2); // the done step and the new one
  assert.ok(plan.some((s) => s.status === 'done' && s.result?.right === 4 && s.doneAt));
});

test('syncAppointments makes goals and homework steps once', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'appointments.json', [
    { id: 'a1', type: 'exam', subject: 'fr', title: 'Test Unité 2', date: addDays(now, 9) },
    { id: 'a2', type: 'homework', subject: 'fr', title: 'S. 31', date: addDays(now, 3), minutes: 20 },
    { id: 'a3', type: 'exam', subject: 'fr', title: 'Alt', date: addDays(now, -3) },
  ]);
  assert.equal(await goals.syncAppointments(KID), 2);
  assert.equal(await goals.syncAppointments(KID), 0);
  const list = await storage.readKidFile(KID, 'goals.json', []);
  assert.equal(list.length, 1);
  assert.equal(list[0].appointmentId, 'a1');
  assert.ok(
    (await storage.readKidFile(KID, 'plan.json', [])).some((s) => s.kind === 'homework' && s.title === 'S. 31'),
  );
});

test('deleting an appointment drops its goal and the open steps', async () => {
  await setUp();
  const { goal } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: addDays(now, 10) },
    'kid',
  );
  await goals.deleteAppointment(KID, goal.appointmentId!);
  assert.equal((await storage.readKidFile(KID, 'goals.json', []))[0].status, 'dropped');
  assert.equal((await storage.readKidFile(KID, 'plan.json', [])).filter((s) => s.status === 'open').length, 0);
  assert.equal((await storage.readKidFile(KID, 'appointments.json', [])).length, 0);
});

test('goalsOverview shows progress and the next steps', async () => {
  await setUp();
  const { steps } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: addDays(now, 10) },
    'ibis',
  );
  await goals.updateStep(KID, steps[0].id, { status: 'done' }, 'kid');
  const overview = (await goals.goalsOverview(KID)) as { goals: { progress: { done: number; total: number } }[] };
  assert.equal(overview.goals[0].progress.done, 1);
  assert.equal(overview.goals[0].progress.total, steps.length);
  assert.match((await learning.takeEvents(KID)).at(-1)!.text, /ticked off/);
});

test('an exam can be changed: the appointment moves along and steps after the new date go away', async () => {
  await setUp();
  const { goal, steps } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: addDays(now, 12) },
    'kid',
  );
  await learning.takeEvents(KID);
  const newDate = addDays(now, 5);
  const changed = await goals.updateGoal(
    KID,
    goal.id,
    { title: 'Prüfung Unité 3', date: newDate, topics: ['Familie', 'Zahlen'] },
    'kid',
  );
  assert.deepEqual(
    [changed.title, changed.targetDate, changed.topics],
    ['Prüfung Unité 3', newDate, ['Familie', 'Zahlen']],
  );
  const [appointment] = await storage.readKidFile(KID, 'appointments.json', []);
  assert.deepEqual([appointment.title, appointment.date], ['Prüfung Unité 3', newDate]);
  const open = (await storage.readKidFile(KID, 'plan.json', [])).filter(
    (s) => s.goalId === goal.id && s.status === 'open',
  );
  assert.ok(open.every((s) => s.date < newDate));
  assert.ok(open.length < steps.length);
  assert.match((await learning.takeEvents(KID)).at(-1)!.text, /changed goal "Prüfung Unité 3".*re-plan/);
  await assert.rejects(goals.updateGoal(KID, goal.id, { date: addDays(now, -1) }, 'kid'), /Zukunft/);
  await assert.rejects(goals.updateGoal(KID, goal.id, { subject: 'nope' }, 'kid'), /Fach gibt es nicht/);
});

test('a goal can be deleted: its open steps and its exam appointment go away', async () => {
  await setUp();
  const { goal } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: addDays(now, 12) },
    'kid',
  );
  await goals.dropGoal(KID, goal.id, 'kid');
  assert.equal((await storage.readKidFile(KID, 'goals.json', []))[0].status, 'dropped');
  assert.equal((await storage.readKidFile(KID, 'appointments.json', [])).length, 0);
  assert.equal((await storage.readKidFile(KID, 'plan.json', [])).filter((s) => s.status === 'open').length, 0);
  assert.match((await learning.takeEvents(KID)).at(-1)!.text, /deleted goal/);
});

test('what comes in an exam can be several longer lines', async () => {
  await setUp();
  const long = 'Seiten 74–90: Wörter zur Familie, mon/ma/mes, Verben être und avoir im Präsens';
  const { goal } = await goals.addGoal(
    KID,
    {
      title: 'Test Unité 2',
      subject: 'fr',
      kind: 'exam',
      date: addDays(now, 10),
      topics: [long, ...Array.from({ length: 20 }, (_, i) => 'Thema ' + i)],
    },
    'kid',
  );
  assert.equal(goal.topics[0], long);
  assert.equal(goal.topics.length, 15);
  const changed = await goals.updateGoal(KID, goal.id, { topics: [long + ' und noch mehr'] }, 'kid');
  assert.equal(changed.topics[0], long + ' und noch mehr');
});

test("the kid's time per day and how well it knows the topics are saved", async () => {
  await setUp();
  const { goal } = await goals.addGoal(
    KID,
    {
      title: 'Prüfung',
      subject: 'fr',
      kind: 'exam',
      date: addDays(now, 10),
      topics: ['Wörter Familie', 'mon, ma, mes'],
    },
    'kid',
  );
  await learning.takeEvents(KID);
  const day = schoolDay(2),
    later = schoolDay(4);
  const saved = await goals.setDayTimes(KID, { [day]: 0, [later]: 99, '1999-01-01': 10, nonsense: 5 }, 'kid');
  assert.deepEqual(saved, { [day]: 0, [later]: 40 }); // past and broken dates are ignored, minutes stop at the parents' limit
  await assert.rejects(
    goals.planGoal(KID, goal.id, [{ date: day, minutes: 15, kind: 'practice', title: 'Üben' }]),
    /no time/,
  );
  const levels = await goals.setTopicLevels(
    KID,
    goal.id,
    { 'Wörter Familie': 'known', 'mon, ma, mes': 'new', Fremd: 'new' },
    'kid',
  );
  assert.deepEqual(levels, { 'Wörter Familie': 'known', 'mon, ma, mes': 'new' }); // only the goal's topics
  const overview = (await goals.goalsOverview(KID)) as { goals: { topicLevels: object }[]; dayTimes: object };
  assert.deepEqual(overview.goals[0].topicLevels, levels);
  assert.deepEqual(overview.dayTimes, { [day]: 0, [later]: 40 });
});

test("a goal on topics: the fixed rule spreads them over the practice steps, other subjects' topics are refused", async () => {
  await setUp();
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: [], material: 0 },
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 2, stumblingBlocks: [], material: 0 },
  ]);
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-1', subject: 'fr', name: 'Unité 1', status: 'active', created: '2026-12-01' },
    { id: 'tp-2', subject: 'fr', name: 'Unité 2', status: 'active', created: '2026-12-01' },
    { id: 'tp-old', subject: 'fr', name: 'Alt', status: 'active', created: '2026-12-01', mergedInto: 'tp-2' },
    { id: 'tp-m', subject: 'ma', name: 'Brüche', status: 'active', created: '2026-12-01' },
  ]);
  await assert.rejects(
    goals.addGoal(KID, { title: 'X', subject: 'fr', kind: 'topic', topicIds: ['tp-m'] }, 'kid'),
    /gibt es nicht mehr/,
  );

  // a merged id leads to the topic that took over, doubles count once
  const { goal, steps } = await goals.addGoal(
    KID,
    { title: 'Test', subject: 'fr', kind: 'exam', date: addDays(now, 10), topicIds: ['tp-1', 'tp-old', 'tp-2'] },
    'kid',
  );
  assert.deepEqual(goal.topicIds, ['tp-1', 'tp-2']);
  const practice = steps.filter((s) => s.kind === 'practice');
  assert.ok(practice.length >= 2);
  assert.deepEqual([...new Set(practice.map((s) => s.topicId))].sort(), ['tp-1', 'tp-2'], 'practice steps take turns');
  assert.ok(
    steps.filter((s) => s.kind !== 'practice').every((s) => !s.topicId),
    'a practice test and a review stay mixed',
  );

  // another subject: the topics of the old one go, and the open steps lose them
  const moved = await goals.updateGoal(KID, goal.id, { subject: 'ma' }, 'kid');
  assert.equal(moved.topicIds, undefined);
  assert.ok(
    (await storage.readKidFile(KID, 'plan.json', []))
      .filter((s) => s.goalId === goal.id)
      .every((s) => !s.topicId && s.subject === 'ma'),
  );
  const back = await goals.updateGoal(KID, goal.id, { topicIds: ['tp-m'] }, 'kid');
  assert.deepEqual(back.topicIds, ['tp-m']);
});

test("a step's topic is always one of its goal's topics; taking one away from the goal frees its steps, and Ibis hears of it", async () => {
  await setUp();
  await storage.writeKidFile(KID, 'days.json', {});
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-1', subject: 'fr', name: 'Unité 1', status: 'active', created: '2026-12-01' },
    { id: 'tp-2', subject: 'fr', name: 'Unité 2', status: 'active', created: '2026-12-01' },
  ]);
  const { goal } = await goals.addGoal(
    KID,
    { title: 'Test', subject: 'fr', kind: 'topic', topicIds: ['tp-1', 'tp-2'] },
    'kid',
  );
  await assert.rejects(
    goals.planGoal(KID, (await goals.addGoal(KID, { title: 'Ohne', subject: 'fr', kind: 'topic' }, 'kid')).goal.id, [
      { date: schoolDay(1), minutes: 10, kind: 'practice', title: 'X', topicId: 'tp-1' },
    ]),
    /topicIds are \[\]/,
    'a goal without topics has no topic steps',
  );
  await goals.planGoal(KID, goal.id, [
    { date: schoolDay(1), minutes: 10, kind: 'practice', title: 'Eins', topicId: 'tp-1' },
    { date: schoolDay(2), minutes: 10, kind: 'practice', title: 'Zwei', topicId: 'tp-2' },
  ]);
  const topicOf = async (title: string) =>
    (await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.goalId === goal.id && s.title === title)?.topicId;
  await goals.updateGoal(KID, goal.id, { title: 'Neu' }, 'kid');
  assert.deepEqual(
    [await topicOf('Eins'), await topicOf('Zwei')],
    ['tp-1', 'tp-2'],
    "a new title keeps every step's topic",
  );
  await learning.takeEvents(KID);
  await goals.updateGoal(KID, goal.id, { topicIds: ['tp-2'] }, 'kid');
  assert.equal(await topicOf('Eins'), undefined, 'taken away from the goal: the step practises the whole subject');
  assert.equal(await topicOf('Zwei'), 'tp-2');
  assert.match((await learning.takeEvents(KID)).map((e) => e.text).join(' '), /topicIds \[tp-1, tp-2\] → \[tp-2\]/);
});

test('the kid names a new topic in the goal form: it is made on saving, and only then', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-1', subject: 'fr', name: 'Unité 1', status: 'active', created: '2026-01-01' },
  ]);
  // a goal that fails (exam without a date) makes no topic
  await assert.rejects(
    goals.addGoal(KID, { title: 'X', subject: 'fr', kind: 'exam', newTopics: ['Unité 3'] }, 'kid'),
    /Datum/,
  );
  assert.equal((await storage.readKidFile(KID, 'topics.json', [])).length, 1);

  const { goal } = await goals.addGoal(
    KID,
    {
      title: 'Test',
      subject: 'fr',
      kind: 'exam',
      date: addDays(now, 10),
      topicIds: ['tp-1'],
      newTopics: ['Unité 3', 'unité 3', '  '],
    },
    'kid',
  );
  const topics = await storage.readKidFile(KID, 'topics.json', []);
  const made = topics.find((t) => t.name === 'Unité 3')!;
  assert.equal(topics.length, 2, 'one new topic: doubles and empty names drop out');
  assert.equal(made.fromMaterial, undefined, 'the kid made it: Ibis never removes it as empty');
  assert.deepEqual(goal.topicIds, ['tp-1', made.id]);
  assert.match((await learning.takeEvents(KID)).map((e) => e.text).join(' '), /new topic\(s\) «Unité 3»/);

  // a name that exists already takes that topic; a new name in the edit form is made too
  const changed = await goals.updateGoal(KID, goal.id, { topicIds: [], newTopics: ['unité 1', 'Wortschatz'] }, 'kid');
  const now2 = await storage.readKidFile(KID, 'topics.json', []);
  assert.equal(now2.length, 3);
  assert.deepEqual(changed.topicIds, ['tp-1', now2.find((t) => t.name === 'Wortschatz')!.id]);

  // Ibis does not make topics this way
  const byIbis = await goals.addGoal(
    KID,
    { title: 'Y', subject: 'fr', kind: 'topic', newTopics: ['Erfunden'] },
    'ibis',
  );
  assert.equal(byIbis.goal.topicIds, undefined);
  assert.equal((await storage.readKidFile(KID, 'topics.json', [])).length, 3);
});

test('a typed name of a topic the goal has already counts once, also at the limit; names match without capitals or accents', async () => {
  await setUp();
  const topics = Array.from({ length: 10 }, (_, i) => ({
    id: `tp-${i}`,
    subject: 'fr',
    name: i === 0 ? 'Unité 1' : `Thema ${i}`,
    status: 'active' as const,
    created: '2026-01-01',
  }));
  await storage.writeKidFile(KID, 'topics.json', topics);
  const ids = topics.map((t) => t.id);
  // ten picked, and «unite 1» typed again: still ten, nothing new is made
  const { goal } = await goals.addGoal(
    KID,
    { title: 'Voll', subject: 'fr', kind: 'topic', topicIds: ids, newTopics: ['unite 1'] },
    'kid',
  );
  assert.deepEqual(goal.topicIds, ids);
  assert.equal((await storage.readKidFile(KID, 'topics.json', [])).length, 10);
  // a really new name at the limit is refused, and nothing is made
  await assert.rejects(
    goals.updateGoal(KID, goal.id, { topicIds: ids, newTopics: ['Neu'] }, 'kid'),
    /höchstens 10 Themen/,
  );
  assert.equal((await storage.readKidFile(KID, 'topics.json', [])).length, 10);
});

test('a step opened again belongs to its goal as it is now: subject and topic follow', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: [], material: 0 },
    { id: 'ma', name: 'Mathe', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: [], material: 0 },
  ]);
  await storage.writeKidFile(KID, 'topics.json', [
    { id: 'tp-a', subject: 'fr', name: 'Unité 1', status: 'active', created: '2026-01-01' },
    { id: 'tp-b', subject: 'fr', name: 'Unité 2', status: 'active', created: '2026-01-01' },
    { id: 'tp-m', subject: 'ma', name: 'Brüche', status: 'active', created: '2026-01-01' },
  ]);
  const { goal, steps } = await goals.addGoal(
    KID,
    { title: 'Test', subject: 'fr', kind: 'topic', topicIds: ['tp-a', 'tp-b'] },
    'kid',
  );
  const plan = await storage.readKidFile(KID, 'plan.json', []);
  plan[0].topicId = 'tp-a';
  await storage.writeKidFile(KID, 'plan.json', plan);
  await goals.updateStep(KID, steps[0].id, { status: 'done' }, 'kid');
  await goals.updateGoal(KID, goal.id, { topicIds: ['tp-b'] }, 'kid'); // A is no longer a topic of the goal
  let step = await goals.updateStep(KID, steps[0].id, { status: 'open' }, 'kid');
  assert.equal(step.topicId, undefined); // practises the goal's topics now, not the old A
  await goals.updateStep(KID, steps[0].id, { status: 'done' }, 'kid');
  await goals.updateGoal(KID, goal.id, { subject: 'ma', topicIds: ['tp-m'] }, 'kid');
  step = await goals.updateStep(KID, steps[0].id, { status: 'open' }, 'kid');
  assert.equal(step.subject, 'ma');
});

test('a step done after the exam was moved earlier is not opened again after the exam', async () => {
  await setUp();
  const { goal, steps } = await goals.addGoal(
    KID,
    { title: 'Prüfung', subject: 'fr', kind: 'exam', date: schoolDay(14) },
    'kid',
  );
  const last = steps.sort((a, b) => b.date.localeCompare(a.date))[0];
  await goals.updateStep(KID, last.id, { status: 'done' }, 'kid');
  await goals.updateGoal(KID, goal.id, { date: schoolDay(2) }, 'kid');
  if (last.date >= schoolDay(2))
    await assert.rejects(goals.updateStep(KID, last.id, { status: 'open' }, 'kid'), /nach der Prüfung/);
  assert.equal((await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.id === last.id)?.status, 'done');
});

test('a step opened again opens a topic goal that was done by its steps; a dropped goal stays closed', async () => {
  await setUp();
  const { goal, steps } = await goals.addGoal(KID, { title: 'Thema', subject: 'fr', kind: 'topic' }, 'kid');
  for (const s of steps) await goals.updateStep(KID, s.id, { status: 'done' }, 'kid'); // the last tick finishes the goal
  assert.equal((await storage.readKidFile(KID, 'goals.json', [])).find((g) => g.id === goal.id)?.status, 'done');
  await goals.updateStep(KID, steps.at(-1)!.id, { status: 'open' }, 'kid'); // ticked by mistake
  assert.equal((await storage.readKidFile(KID, 'goals.json', [])).find((g) => g.id === goal.id)?.status, 'active');
  await goals.dropGoal(KID, goal.id, 'kid');
  await assert.rejects(goals.updateStep(KID, steps[0].id, { status: 'open' }, 'kid'), /beendet/);
});
