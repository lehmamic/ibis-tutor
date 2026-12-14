import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic } from '../../../../test/fakes/topics.ts';
import { GoalBook } from '../goals/GoalBook.ts';
import type { GoalProps, PlanStepProps } from '../goals/types.ts';
import { KidError } from '../KidError.ts';
import type { TopicEvent } from './events.ts';
import { DEFAULT_TOPIC } from './Topic.ts';
import { TopicBook } from './TopicBook.ts';

const KID = 'kim';

let n = 0;

const fresh = () => ({ id: `tp-${++n}`, created: '2026-12-07T10:00:00.000Z' });

const book = (...topics: ReturnType<typeof topic>[]) => TopicBook.restore(KID, topics);

const told = (b: TopicBook) => b.takeEvents() as TopicEvent[];

const kidError = (pattern: RegExp) => (e: unknown) => e instanceof KidError && pattern.test(e.message);

test('the kid adds a topic: a clean name, new among the live topics of the subject', () => {
  const b = book(
    topic('tp-old', 'ma', { name: 'Brüche', mergedInto: 'tp-x' }),
    topic('tp-x', 'ma', { name: 'Zahlen' }),
  );
  const t = b.add('ma', '  Dezimal  zahlen ', fresh());
  assert.equal(t.name, 'Dezimal zahlen');
  assert.deepEqual(told(b), [{ type: 'TopicAdded', topicId: t.id, name: 'Dezimal zahlen', subject: 'ma' }]);
  assert.throws(() => b.add('ma', 'dezimal zahlen', fresh()), kidError(/«dezimal zahlen» gibt es schon/));
  assert.throws(() => b.add('ma', '   ', fresh()), kidError(/Gib dem Thema einen Namen/));
  b.add('fr', 'Dezimal zahlen', fresh());
  b.add('ma', 'Brüche', fresh());
  assert.equal(b.live().length, 4);
});

test('a topic named in the goal form or for material: found by its name, else made without an event', () => {
  const b = book(topic('tp-u', 'fr', { name: 'Unité 1', status: 'done' }));
  assert.equal(b.findOrAdd('fr', 'unite 1', 'goal', fresh()).id, 'tp-u');
  assert.equal(b.canonical('tp-u')!.status, 'done', 'the goal form does not reopen it');
  assert.equal(b.findOrAdd('fr', 'Unité 1', 'material', fresh()).status, 'active', 'new material reopens it');
  const made = b.findOrAdd('fr', '', 'material', fresh());
  assert.equal(made.name, DEFAULT_TOPIC);
  assert.equal(made.fromMaterial, true);
  assert.equal(b.findOrAdd('fr', 'Neu', 'goal', fresh()).fromMaterial, false);
  assert.throws(() => b.findOrAdd('fr', ' ', 'goal', fresh()), kidError(/Namen/));
  assert.deepEqual(told(b), []);
});

test("rename and status: the kid decides about the topic, so it is the kid's now", () => {
  const b = book(
    topic('tp-a', 'ma', { name: 'Brüche', fromMaterial: true }),
    topic('tp-b', 'ma', { name: 'Zahlen' }),
    topic('tp-m', 'ma', { mergedInto: 'tp-a' }),
  );
  assert.throws(() => b.rename('tp-a', 'zahlen'), kidError(/gibt es schon/));
  assert.throws(() => b.rename('tp-gone', 'X'), kidError(/gibt es nicht mehr/));
  const renamed = b.rename('tp-m', 'Brüche und Zahlen');
  assert.equal(renamed.id, 'tp-a');
  assert.equal(renamed.fromMaterial, false);
  b.rename('tp-a', 'brüche und zahlen');
  b.setStatus('tp-b', 'done');
  assert.deepEqual(told(b), [
    { type: 'TopicRenamed', topicId: 'tp-a', before: 'Brüche', name: 'Brüche und Zahlen', status: 'active' },
    { type: 'TopicRenamed', topicId: 'tp-a', before: 'Brüche und Zahlen', name: 'brüche und zahlen', status: 'active' },
    { type: 'TopicStatusChanged', topicId: 'tp-b', name: 'Zahlen', status: 'done' },
  ]);
  assert.throws(() => b.setStatus('tp-b', 'old' as never), kidError(/«aktuell» oder «abgeschlossen»/));
});

test('merge: same subject, not into itself; the old topic points on, and what was current stays current', () => {
  const b = book(
    topic('tp-a', 'fr', { name: 'Unité 1' }),
    topic('tp-b', 'fr', { name: 'Unité 2', status: 'done', fromMaterial: true }),
    topic('tp-m', 'ma'),
    topic('tp-c', 'fr', { mergedInto: 'tp-b' }),
  );
  assert.throws(() => b.merge('tp-a', 'tp-m'), kidError(/gleichen Fach/));
  assert.throws(() => b.merge('tp-c', 'tp-b'), kidError(/sich selbst/), 'a merged id leads to the topic it went into');
  assert.throws(() => b.merge('tp-a', 'tp-x'), kidError(/gibt es nicht mehr/));
  const { from, into } = b.merge('tp-a', 'tp-c');
  assert.equal(from.id, 'tp-a');
  assert.equal(into.id, 'tp-b');
  assert.equal(b.canonical('tp-a')!.id, 'tp-b');
  assert.equal(into.status, 'active');
  assert.equal(into.fromMaterial, false);
  assert.deepEqual(told(b), [
    { type: 'TopicMerged', fromId: 'tp-a', fromName: 'Unité 1', intoId: 'tp-b', intoName: 'Unité 2', reason: 'kid' },
  ]);
  const done = book(topic('tp-a', 'fr', { status: 'done' }), topic('tp-b', 'fr', { status: 'done' }));
  done.merge('tp-a', 'tp-b');
  assert.equal(done.canonical('tp-b')!.status, 'done', 'two closed topics stay closed');
});

test('leaving: only a topic Ibis made goes away, and never one a topic of the kid went into', () => {
  const b = book(
    topic('tp-ibis', 'fr', { fromMaterial: true }),
    topic('tp-kid', 'fr'),
    topic('tp-into', 'fr', { fromMaterial: true }),
    topic('tp-k2', 'fr', { mergedInto: 'tp-into' }),
  );
  assert.equal(b.leaving('tp-ibis')?.id, 'tp-ibis');
  assert.equal(b.leaving('tp-kid'), undefined);
  assert.equal(b.leaving('tp-into'), undefined);
  assert.equal(b.leaving(undefined), undefined);
});

test("leave: chosen with a target in the subject merges; chosen without one stays; else removed with Ibis' merged topics", () => {
  const setUp = () =>
    book(
      topic('tp-old', 'fr', { fromMaterial: true }),
      topic('tp-new', 'fr'),
      topic('tp-ma', 'ma'),
      topic('tp-sub', 'fr', { fromMaterial: true, mergedInto: 'tp-old' }),
    );
  const merged = setUp();
  assert.equal(merged.leave(merged.leaving('tp-old')!, true, 'tp-new'), 'merged');
  assert.equal(merged.canonical('tp-sub')!.id, 'tp-new');
  assert.deepEqual(told(merged), [
    {
      type: 'TopicMerged',
      fromId: 'tp-old',
      fromName: 'tp-old',
      intoId: 'tp-new',
      intoName: 'tp-new',
      reason: 'materialLeft',
    },
  ]);
  for (const target of [undefined, 'tp-ma', 'tp-old']) {
    const stays = setUp();
    assert.equal(stays.leave(stays.leaving('tp-old')!, true, target), 'stays', String(target));
    assert.deepEqual(told(stays), []);
  }
  const removed = setUp();
  assert.equal(removed.leave(removed.leaving('tp-old')!, false, 'tp-new'), 'removed');
  assert.deepEqual(
    removed.list().map((t) => t.id),
    ['tp-new', 'tp-ma'],
  );
  assert.deepEqual(told(removed), [{ type: 'TopicRemoved', topicId: 'tp-old', name: 'tp-old', removed: ['tp-sub'] }]);
});

test("goals follow a merge, and a goal or open step is the kid's choice of a topic", () => {
  const goal = (id: string, topicIds: string[], status: GoalProps['status'] = 'active'): GoalProps => ({
    id,
    title: id,
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds },
    status,
    created: '',
  });
  const step = (id: string, topicId: string, status: PlanStepProps['status'] = 'open'): PlanStepProps => ({
    id,
    subject: 'fr',
    date: '2026-12-08',
    minutes: 15,
    kind: 'practice',
    title: id,
    focus: [],
    topicId,
    status,
  });
  const goals = GoalBook.restore(KID, {
    goals: [goal('g-1', ['tp-a', 'tp-b']), goal('g-2', ['tp-x'], 'dropped')],
    plan: [step('s-1', 'tp-a'), step('s-2', 'tp-y', 'done')],
    appointments: [],
  });
  assert.equal(
    goals.choosesTopic((id) => id === 'tp-a'),
    true,
  );
  assert.equal(
    goals.choosesTopic((id) => id === 'tp-x'),
    false,
    'a dropped goal does not count',
  );
  assert.equal(
    goals.choosesTopic((id) => id === 'tp-y'),
    false,
    'a done step does not count',
  );
  goals.followTopicMerge('tp-a', 'tp-b');
  const files = goals.toFiles();
  assert.deepEqual(files.goals[0].scope.topicIds, ['tp-b']);
  assert.equal(files.plan[0].topicId, 'tp-b');
  assert.deepEqual(goals.takeEvents(), []);
});

test('objectives: added without doubles and capped, kept on the live topic, joined on a merge', () => {
  const b = book(topic('tp-a', 'fr', { objectives: ['Ich kann zählen.'] }), topic('tp-b', 'fr'));
  b.addObjectives('tp-a', ['ich kann zählen.', '  Ich kann meine Familie vorstellen. ', '', 42]);
  assert.deepEqual(b.canonical('tp-a')?.objectives, ['Ich kann zählen.', 'Ich kann meine Familie vorstellen.', '42']);
  b.addObjectives(
    'tp-b',
    Array.from({ length: 30 }, (_, i) => `Ziel ${i}`),
  );
  assert.equal(b.canonical('tp-b')?.objectives.length, 20);
  b.merge('tp-a', 'tp-b');
  assert.equal(b.canonical('tp-b')?.objectives.length, 20);
  const c = book(topic('tp-a', 'fr', { objectives: ['A'] }), topic('tp-b', 'fr', { objectives: ['B'] }));
  c.merge('tp-a', 'tp-b');
  assert.deepEqual(c.canonical('tp-a')?.objectives, ['B', 'A']);
  assert.deepEqual(book(topic('tp-x')).list()[0].objectives, undefined);
});

test('the method the parents chose stays when Ibis proposes another one, and only their choice raises an event', () => {
  const b = TopicBook.restore('kim', [{ id: 'tp-a', subject: 'fr', name: 'Familie', status: 'active', created: '' }]);
  assert.equal(b.proposeMethod('tp-a', 'one'), 'set');
  assert.deepEqual([b.list()[0].method, b.list()[0].methodBy], ['one', 'ibis']);
  assert.deepEqual(b.takeEvents(), []);
  b.setMethod('tp-a', { id: 'two', name: 'Zwei' });
  assert.deepEqual(b.takeEvents(), [{ type: 'TopicMethodChanged', topicId: 'tp-a', name: 'Familie', method: 'Zwei' }]);
  assert.equal(b.proposeMethod('tp-a', 'one'), 'parentsChose');
  assert.deepEqual([b.list()[0].method, b.list()[0].methodBy], ['two', 'parents']);
});

test('a merge keeps the method of the topic that stays', () => {
  const b = TopicBook.restore('kim', [
    { id: 'tp-a', subject: 'fr', name: 'A', status: 'active', created: '', method: 'one' },
    { id: 'tp-b', subject: 'fr', name: 'B', status: 'active', created: '', method: 'two' },
  ]);
  b.merge('tp-a', 'tp-b');
  assert.equal(b.canonical('tp-a')?.state.method, 'two');
});
