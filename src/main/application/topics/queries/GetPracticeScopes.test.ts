import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { topic, topicDeps } from '../../../../../test/fakes/topics.ts';
import type { Task, Word } from '../../../../shared/views/content.ts';
import type { GoalProps, PlanStepProps } from '../../../domain/goals/types.ts';
import type { Listen } from '../../../domain/languages/types.ts';
import { GetPracticeScopesQueryHandler } from './GetPracticeScopes.ts';

const KID = 'kim';

const task = (id: string, topicId?: string, subject = 'fr') =>
  ({ id, subject, topic: 'Tag', level: 1, kind: 'word', question: ['q'], solutions: ['a'], topicId }) as Task;
const word = (id: string, topicId?: string) => ({ id, subject: 'fr', question: 'q', answer: 'a', topicId }) as Word;
const goal = (id: string, topicIds: string[]): GoalProps => ({
  id,
  title: id,
  subject: 'fr',
  kind: 'topic',
  scope: { topicIds },
  status: 'active',
  created: TODAY,
});
const step = (id: string, goalId: string, topicId?: string): PlanStepProps => ({
  id,
  goalId,
  subject: 'fr',
  date: TODAY,
  minutes: 10,
  kind: 'practice',
  title: id,
  focus: [],
  status: 'open',
  ...(topicId ? { topicId } : {}),
});

async function scopes({ listening, listen }: { listening?: boolean; listen?: Listen } = {}) {
  const w = topicDeps();
  w.topics.topics.push(
    topic('tp-a'),
    topic('tp-old', 'fr', { mergedInto: 'tp-a' }),
    topic('tp-b'),
    topic('tp-m', 'ma'),
  );
  w.content.tasks.push(
    task('t-1', 'tp-a'),
    task('t-2', 'tp-old'),
    task('t-3', 'tp-b'),
    task('t-4', 'tp-b'),
    task('t-5', 'tp-b'),
    task('t-6', 'tp-b'),
    task('t-7'),
    task('t-m', 'tp-m', 'ma'),
  );
  if (listen) w.content.tasks.forEach((t) => t.topicId === 'tp-b' && Object.assign(t, { listen }));
  w.content.words.push(word('w-1', 'tp-b'));
  w.content.subjects.push({
    id: 'fr',
    name: 'Französisch',
    color: '',
    book: '',
    material: 0,
    ...(listening ? { listening } : {}),
  });
  w.goals.seed(KID, {
    goals: [goal('g-ab', ['tp-a', 'tp-b']), goal('g-a', ['tp-old', 'tp-m'])],
    plan: [step('s-a', 'g-ab', 'tp-old'), step('s-gone', 'g-ab', 'tp-gone'), step('s-free', 'g-ab')],
  });
  w.states['w-1'] = { box: 5, streak: 0, last: TODAY };
  w.states['t-1'] = { box: 1, streak: 1, last: TODAY };
  return new GetPracticeScopesQueryHandler(w.topicDeps).handle({ kidId: KID });
}

test("a step's area is its own topic, else its goal's topics; merged ids lead to the live topic", async () => {
  const view = await scopes();
  assert.deepEqual(view.steps['s-a'].topicIds, ['tp-a']);
  assert.deepEqual(view.steps['s-gone'].topicIds, ['tp-a', 'tp-b'], 'its topic is gone: the goal topics');
  assert.deepEqual(view.steps['s-free'].topicIds, ['tp-a', 'tp-b']);
  assert.deepEqual([view.steps['s-a'].tasks, view.steps['s-a'].words], [2, 0]);
});

test("a goal's area holds only topics of its subject; a topic's area follows merges; a subject has no topics", async () => {
  const view = await scopes();
  assert.deepEqual(view.goals['g-a'].topicIds, ['tp-a']);
  assert.deepEqual(view.topics['tp-old'].topicIds, ['tp-a']);
  assert.deepEqual([view.topics['tp-b'].tasks, view.topics['tp-b'].words], [4, 1]);
  assert.deepEqual(view.subjects.fr.topicIds, []);
  assert.deepEqual([view.subjects.fr.tasks, view.subjects.fr.words], [7, 1]);
});

test('enough, thin and widen per way: a sheet needs 4 items, flashcards a word, and widen asks the whole subject', async () => {
  const a = (await scopes()).topics['tp-a'].ways;
  assert.deepEqual(a.sheet, { enough: false, thin: true, widen: true });
  assert.deepEqual(a.flashcards, { enough: false, thin: true, widen: true });
  assert.deepEqual(a.mixed, { enough: true, thin: false, widen: false });
  assert.deepEqual(a.screen, { enough: true, thin: false, widen: false });
  const b = (await scopes()).topics['tp-b'].ways;
  assert.deepEqual(b.sheet, { enough: true, thin: false, widen: false });
  const whole = (await scopes()).subjects.fr.ways;
  assert.deepEqual(whole.sheet, { enough: true, thin: false, widen: false }, 'the whole subject is never thin');
});

test('an area says how much is practised and secure, and which methods it uses', async () => {
  const view = await scopes();
  assert.deepEqual(view.subjects.fr.learning, { total: 8, practised: 2, due: 1, secure: 1, dueSecure: 0 });
  assert.deepEqual(view.topics['tp-a'].learning, { total: 2, practised: 1, due: 1, secure: 0, dueSecure: 0 });
  assert.deepEqual(view.subjects.fr.methods, ['Karteikasten']);
});

test('listening tasks count for the screen only when listening is on, and never for a sheet', async () => {
  const listen = { lang: 'fr-FR', lines: [{ text: 'Il pleut.' }] };
  const way = async (listening: boolean) => (await scopes({ listening, listen })).topics['tp-b'];
  const on = await way(true);
  assert.deepEqual([on.tasks, on.ways.sheet.enough, on.ways.mixed.enough], [4, false, true]);
  const off = await way(false);
  assert.deepEqual([off.tasks, off.ways.sheet.enough, off.ways.mixed.enough], [0, false, false]);
});
