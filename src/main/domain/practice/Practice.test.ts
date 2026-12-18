import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answerStars } from '../progress/rewards.ts';
import { ROUND_ITEMS, SESSION_ITEMS_MAX } from './amounts.ts';
import { WRITE_SOMETHING } from './checkAnswer.ts';
import { mistakeTag, NO_PLAYS_LEFT, NOTHING_TO_HEAR, Practice } from './Practice.ts';
import type { PracticeInfo, PracticeTask } from './types.ts';

const task = (id: string, over: Partial<PracticeTask> = {}): PracticeTask => ({
  id,
  subject: 'fr',
  topic: 'Familie',
  level: 2,
  kind: 'word',
  question: ['die Mutter'],
  solutions: ['la mère'],
  explain: '',
  hint: '',
  ...over,
});

const word = (id: string) => task('word-' + id, { wordId: id, topic: 'Karteikasten', level: 0 });

const info = (mode: PracticeInfo['mode'] = 'mixed'): Omit<PracticeInfo, 'kind'> => ({
  mode,
  subjectId: 'fr',
  topicIds: [],
  startedAt: '2026-12-07T10:00:00.000Z',
});

const alone = (tasks: PracticeTask[], mode: PracticeInfo['mode'] = 'mixed') => Practice.alone('kim', info(mode), tasks);

test('tries per way: alone 2, with Ibis 3, in a practice test 1', () => {
  assert.equal(alone([task('a')]).tries, 2);
  assert.equal(Practice.withIbis('kim', info('learn')).tries, 3);
  assert.equal(Practice.withIbis('kim', info('test')).tries, 1);
});

test('stars come from the try that was right, none after the last try', () => {
  const p = alone([task('a'), task('b'), task('c')]);
  p.answer('la mère');
  p.next();
  p.answer('x');
  p.answer('la mère');
  p.next();
  p.answer('x');
  p.answer('y');
  assert.equal(p.stars, answerStars(1) + answerStars(2));
  assert.deepEqual(p.answerCounts, { firstTry: 1, secondTry: 1 });
  assert.deepEqual(
    p.over.map((r) => r.attempts.length),
    [1, 2, 2],
  );
});

test('an empty answer uses no try and says so', () => {
  const p = alone([task('a')]);
  const out = p.answer('   ');
  assert.deepEqual([out.counted, out.hint, p.current!.attempts.length], [false, WRITE_SOMETHING, 0]);
  const choice = alone([task('c', { kind: 'choice', choices: ['x', 'y'], solutions: ['x'] })]);
  assert.equal(choice.answer('').counted, true);
});

test('an answer to a task that is over counts nothing', () => {
  const p = alone([task('a'), task('b')]);
  p.answer('la mère');
  const late = p.answer('x');
  assert.deepEqual([late.counted, late.over, p.current!.attempts.length], [false, true, 1]);
});

test('«right» means right on the first try; the mistake tag is the first tagged wrong try, else the topic', () => {
  const p = alone([task('a'), task('b'), task('c')]);
  p.answer('la mere');
  p.answer('la mère');
  p.next();
  p.answer('xyz');
  p.answer('qqq');
  p.next();
  p.answer('la mère');
  const s = p.toSession('2026-12-07T10:30:00.000Z')!;
  assert.deepEqual(
    s.tasks.map((t) => [t.correct, t.tag]),
    [
      [false, 'Akzent'],
      [false, 'Wort'],
      [true, undefined],
    ],
  );
  assert.deepEqual([s.correct, s.total, s.mode], [1, 3, 'mixed']);
});

test('a small form slip on the first try is right: full stars, the form tag stays, flashcards do not repeat it', () => {
  const p = alone([word('w1'), word('w2')], 'flashcards');
  const out = p.answer('la  mère');
  assert.deepEqual(
    [out.ok, out.over, out.tag, out.note],
    [true, true, 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'],
  );
  assert.ok(out.diff);
  p.next();
  p.answer('la mère');
  assert.ok(!p.next());
  const s = p.toSession('2026-12-07')!;
  assert.equal(s.stars, 2 * answerStars(1));
  assert.deepEqual(
    s.tasks.map((t) => [t.correct, t.tag]),
    [
      [true, 'Form: Leerschlag'],
      [true, undefined],
    ],
  );
});

for (const mode of ['mixed', 'flashcards'] as const)
  test(`${mode}: a missed item comes back once, after three others`, () => {
    const make = mode === 'mixed' ? task : word;
    const p = alone(
      ['a', 'b', 'c', 'd', 'e'].map((id) => make(id)),
      mode,
    );
    const missed = p.current!.task.id;
    p.answer('x');
    p.answer('y');
    const order: string[] = [];
    while (p.next()) {
      order.push(p.current!.task.id);
      if (p.current!.task.id === missed) {
        p.answer('x');
        p.answer('y');
      } else p.answer('la mère');
    }
    assert.equal(order.indexOf(missed), 3);
    assert.equal(order.filter((id) => id === missed).length, 1);
    assert.equal(order.length, 5);
  });

test('with few items left a missed one comes back at the end', () => {
  const p = alone([task('a'), task('b')]);
  p.answer('x');
  p.answer('la mère');
  assert.equal(p.left, 2);
  p.next();
  p.answer('la mère');
  assert.ok(p.next());
  assert.equal(p.current!.task.id, 'a');
});

test('the answers name the learning item: the word, the task, or the base of a variant', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.put(word('w1'));
  p.answer('la mère');
  p.put(task('a~1'), 'a');
  p.answer('x');
  p.answer('la mère');
  p.put(task('b'));
  assert.deepEqual(p.itemAnswers, [
    { itemId: 'w1', correct: true },
    { itemId: 'a', correct: false },
  ]);
  assert.deepEqual(p.recentItems, ['w1', 'a', 'b']);
});

test('an open practice of an older version, with the level of its subject, still reads back', () => {
  const old = { ...alone([task('a'), task('b')]).toState(), level: 3, startLevel: 2 };
  const back = Practice.restore('kim', old);
  assert.equal(back.answer('la mère').ok, true);
  assert.ok(!('level' in back.toState()));
});

test('changing the subject forgets what was listed, and an old state without a list restores', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.markListed(['x']);
  p.chooseSubject('ma');
  assert.equal(p.toState().listed, undefined);
  const { listed: _listed, ...old } = p.toState();
  assert.equal(Practice.restore('kim', { ...old, kind: 'ibis' }).allows({ id: 'x', subject: 'fr' }, 'task', []), false);
});

const choice = (id: string) =>
  task(id, { kind: 'choice', question: ['Voici ___ cousins.'], choices: ['mes', 'mon', 'ma'], solutions: ['mes'] });
const alwaysZero = () => 0;

test('alone: the answers of a choice task are mixed, and the right text counts, not the place', () => {
  const p = Practice.alone('kim', info(), [choice('a'), choice('b')], alwaysZero);
  assert.deepEqual(p.current!.task.choices, ['mon', 'ma', 'mes']);
  assert.equal(p.answer('mon').ok, false);
  assert.equal(p.answer('mes').ok, true);
  p.next();
  assert.deepEqual(p.current!.task.choices, ['mon', 'ma', 'mes']);
});

test('with Ibis: a shown choice task has mixed answers, its other fields stay', () => {
  const p = Practice.withIbis('kim', info('learn'), {}, alwaysZero);
  const shown = p.put(choice('a'));
  assert.deepEqual(shown.task.choices, ['mon', 'ma', 'mes']);
  assert.deepEqual(shown.task.solutions, ['mes']);
  assert.deepEqual(p.put(task('b')).task, task('b'));
});

test('after a crash the kid sees the same order of the answers', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.put(choice('a'));
  const back = Practice.restore('kim', JSON.parse(JSON.stringify(p.toState())), () => 0.99);
  assert.deepEqual(back.current!.task.choices, p.current!.task.choices);
});

const wrongThreeTimes = (p: Practice) => ['x', 'y', 'z'].forEach((x) => p.answer(x));

test('with Ibis: after a shown solution the next task waits until the kid moves on', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.put(task('a'));
  wrongThreeTimes(p);
  assert.equal(p.waitsForKid, true);
  const held = p.put(task('b'));
  assert.equal(held.shownId, 's2');
  assert.equal(p.current?.shownId, 's1');
  const replaced = p.put(task('c'));
  assert.equal(replaced.shownId, 's3');
  assert.equal(p.current?.shownId, 's1');
  assert.equal(p.answer('la mère').counted, false);
  assert.equal(p.answered.length, 1);

  assert.equal(p.moveOn()?.shownId, 's3');
  assert.equal(p.current?.shownId, 's3');
  assert.equal(p.waitsForKid, false);
  assert.deepEqual(
    p.finished.map((r) => [r.shownId, r.seen]),
    [['s1', true]],
  );
  assert.equal(p.moveOn(), null);
});

test('with Ibis: «Weiter» before a next task only marks the solution as read, and the next task comes at once', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.put(task('a'));
  p.reveal();
  assert.equal(p.waitsForKid, true);
  assert.equal(p.moveOn(), null);
  assert.equal(p.waitsForKid, false);
  assert.equal(p.put(task('b')).shownId, p.current?.shownId);
});

test('with Ibis: a right answer and the test mode never wait', () => {
  const right = Practice.withIbis('kim', info('learn'));
  right.put(task('a'));
  right.answer('x');
  right.answer('la mère');
  assert.equal(right.waitsForKid, false);
  assert.equal(right.put(task('b')).shownId, right.current?.shownId);

  const exam = Practice.withIbis('kim', info('test'));
  exam.put(task('a'));
  exam.answer('x');
  assert.equal(exam.waitsForKid, false);
  assert.equal(exam.put(task('b')).shownId, exam.current?.shownId);
});

test('with Ibis: every mode except the test waits after a shown solution, like the view shows it', () => {
  const p = Practice.withIbis('kim', info('mixed'));
  p.put(task('a'));
  wrongThreeTimes(p);
  assert.equal(p.waitsForKid, true);
  assert.equal(p.current?.shownId, 's1');
  p.put(task('b'));
  assert.equal(p.current?.shownId, 's1');
});

test('with Ibis: a waiting task survives a crash, and finishing drops it without counting it', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.put(task('a'));
  wrongThreeTimes(p);
  p.put(task('b'));
  const back = Practice.restore('kim', JSON.parse(JSON.stringify(p.toState())));
  assert.deepEqual(back.toState(), p.toState());
  assert.deepEqual(back.extra, {});
  assert.equal(back.waitsForKid, true);
  assert.equal(back.moveOn()?.shownId, 's2');

  p.finish();
  assert.equal(p.toState().held, undefined);
  assert.equal(p.toSession('2026-12-07')!.total, 1);
});

test('the session id comes from the start and the kind, so a finish run again finds the same one', () => {
  const started = Practice.alone('kim', { ...info(), startedAt: '2026-12-07T10:00:00.000Z' }, [task('a')]);
  assert.equal(started.sessionId, '2026-12-07T10:00:00.000Z-alone');
  assert.equal(Practice.restore('kim', started.toState()).sessionId, started.sessionId);
  const withIbis = Practice.withIbis('kim', { ...info('learn'), startedAt: '2026-12-07T10:00:00.000Z' });
  assert.equal(withIbis.sessionId, '2026-12-07T10:00:00.000Z-ibis');
  const older = Practice.restore('kim', { ...started.toState(), startedAt: undefined as unknown as string });
  assert.equal(older.sessionId, undefined);
  const broken = Practice.restore('kim', { ...started.toState(), startedAt: '7. Dez 10:00' });
  assert.equal(broken.sessionId, undefined);
});

const ibisPractice = (mode: PracticeInfo['mode'] = 'learn') => Practice.withIbis('kim', info(mode));
const placeValue = { label: 'placeValue' as const, step: 'vergleicht die Anzahl Ziffern' };

test('a diagnosis without an id is about the task on the screen and goes on its last wrong try', () => {
  const p = ibisPractice();
  p.put(task('a'));
  p.answer('x');
  p.answer('y');
  p.diagnose(placeValue);
  assert.deepEqual(
    p.current!.attempts.map((a) => a.diagnosis),
    [undefined, placeValue],
  );
  p.diagnose({ label: 'units', step: 'cm statt m' });
  assert.equal(p.current!.attempts[1].diagnosis?.label, 'units');
});

test('a finished task can still be diagnosed, and the label text becomes its mistake tag in the session', () => {
  const p = ibisPractice();
  const first = p.put(task('a'));
  p.answer('x');
  p.answer('la mère');
  p.put(task('b'));
  p.diagnose(placeValue, first.shownId);
  const back = Practice.restore('kim', JSON.parse(JSON.stringify(p.toState())));
  const [saved] = back.toSession('2026-12-07')!.tasks;
  assert.equal(saved.tag, 'Stellenwert');
  assert.deepEqual(saved.diagnosis, placeValue);
});

test('the label «other» keeps the tag of the app', () => {
  const p = ibisPractice();
  p.put(task('a'));
  p.answer('x');
  p.diagnose({ label: 'other', step: 'rät' });
  assert.equal(mistakeTag(p.current!), 'Wort');
});

test('there is nothing to diagnose without a wrong answer or for an unknown task', () => {
  const p = ibisPractice();
  assert.throws(() => p.diagnose(placeValue), /No task on the screen/);
  p.put(task('a'));
  assert.throws(() => p.diagnose(placeValue), /no wrong answer/);
  p.answer('la mère');
  assert.throws(() => p.diagnose(placeValue), /no wrong answer/);
  assert.throws(() => p.diagnose(placeValue, 's9'), /Unknown shownId/);
});

test('with Ibis: a session shows the longest planned round and its variants, and stops only after that', () => {
  const p = Practice.withIbis('kim', info('learn'));
  for (let i = 0; i < ROUND_ITEMS.max; i++) p.put(task('t' + i));
  for (let i = ROUND_ITEMS.max; i < SESSION_ITEMS_MAX; i++) p.put(task('v' + i), 't0');
  assert.throws(() => p.put(task('late')), /long enough/);
});

const TEXT = { lang: 'fr-FR', textId: 'l1', questions: 2, lines: [{ text: 'Je suis dans la forêt.' }] };

test('a listening task is heard as often as the child likes, in a test three times, also after a restart', () => {
  const learn = alone([task('a', { listen: TEXT })]);
  for (let i = 0; i < 5; i++) assert.deepEqual(learn.hear().lines, TEXT.lines);
  assert.equal(learn.playsLeft, undefined);

  const p = Practice.withIbis('kim', info('test'));
  const { shownId } = p.put(task('a', { listen: TEXT }));
  p.hear(shownId);
  p.hear(shownId);
  const back = Practice.restore('kim', JSON.parse(JSON.stringify(p.toState())))!;
  assert.equal(back.playsLeft, 1);
  back.hear(shownId);
  assert.throws(() => back.hear(shownId), { message: NO_PLAYS_LEFT });
});

test('nothing is heard without a listening task or for a task that is gone', () => {
  assert.throws(() => alone([task('a')]).hear(), { message: NOTHING_TO_HEAR });
  const p = Practice.withIbis('kim', info('learn'));
  p.put(task('a', { listen: TEXT }));
  assert.throws(() => p.hear('s99'), { message: NOTHING_TO_HEAR });
});

test('the text shows only when the last question about it is over', () => {
  const p = alone([task('a', { listen: TEXT }), task('b', { listen: TEXT })]);
  assert.equal(p.transcript, undefined);
  p.answer('la mère');
  assert.equal(p.transcript, undefined, 'another question about this text is still to come');
  p.next();
  assert.equal(p.transcript, undefined);
  p.answer('la mère');
  assert.deepEqual(p.transcript, TEXT);

  const ibis = Practice.withIbis('kim', info('learn'));
  ibis.put(task('a', { listen: TEXT }));
  ibis.answer('la mère');
  assert.equal(ibis.transcript, undefined);
  ibis.put(task('b', { listen: TEXT }));
  ibis.answer('la mère');
  assert.deepEqual(ibis.transcript, TEXT);
});

test('an answer by ear counts for its direction and keeps it in the session', () => {
  const p = alone([task('word-w1~hear-write', { wordId: 'w1', direction: 'hear-write', listen: TEXT })]);
  p.answer('la mère');
  assert.deepEqual(p.itemAnswers, [{ itemId: 'w1~hear-write', correct: true }]);
  const [answered] = p.toSession('2026-12-07T10:05:00.000Z')!.tasks;
  assert.deepEqual([answered.wordId, answered.direction, answered.taskId], ['w1', 'hear-write', undefined]);
});

test('a practice remembers whether listening belongs to it', () => {
  const p = Practice.alone('kim', { ...info(), listening: false }, [task('a')]);
  assert.equal(p.scope.listening, false);
  assert.equal(Practice.restore('kim', JSON.parse(JSON.stringify(p.toState())))!.scope.listening, false);
  assert.equal('listening' in alone([task('a')]).scope, false);
});
