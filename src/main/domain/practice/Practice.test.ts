import assert from 'node:assert/strict';
import { test } from 'node:test';

import { WRITE_SOMETHING } from './checkAnswer.ts';
import { mistakeTag, nextDifficulty, Practice, starsFor } from './Practice.ts';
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

const word = (id: string) => task('word-' + id, { wordId: id, topic: 'Lernkartei', level: 0 });

const info = (mode: PracticeInfo['mode'] = 'mixed'): Omit<PracticeInfo, 'kind'> => ({
  mode,
  subjectId: 'fr',
  topicIds: [],
  startedAt: '2026-12-07T10:00:00.000Z',
});

const alone = (tasks: PracticeTask[], mode: PracticeInfo['mode'] = 'mixed', level = 2) =>
  Practice.alone('kim', info(mode), tasks, level);

test('difficulty goes up after two right and down after two wrong', () => {
  assert.equal(nextDifficulty(2, [true, true]).level, 3);
  assert.equal(nextDifficulty(2, [false, false]).level, 1);
  assert.equal(nextDifficulty(5, [true, true]).level, 5);
});

test('tries per way: alone 2, with Ibis 3, in a practice test 1', () => {
  assert.equal(alone([task('a')]).tries, 2);
  assert.equal(Practice.withIbis('kim', info('learn')).tries, 3);
  assert.equal(Practice.withIbis('kim', info('test')).tries, 1);
});

test('stars: 15 on the first try, 8 on the second, none after', () => {
  assert.deepEqual([1, 2, 3].map(starsFor), [15, 8, 0]);
  const p = alone([task('a'), task('b'), task('c')]);
  p.answer('la mère');
  p.next();
  p.answer('x');
  p.answer('la mère');
  p.next();
  p.answer('x');
  p.answer('y');
  assert.equal(p.stars, 23);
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
  assert.equal(s.stars, 30);
  assert.deepEqual(
    s.tasks.map((t) => [t.correct, t.tag]),
    [
      [true, 'Form: Leerschlag'],
      [true, undefined],
    ],
  );
});

test('mixed: the level goes up after 2 right and down after 2 wrong', () => {
  const p = alone([task('a'), task('b'), task('c'), task('d')], 'mixed', 3);
  assert.equal(p.answer('la mère').levelChange, undefined);
  p.next();
  assert.equal(p.answer('la mère').levelChange, 'up');
  assert.equal(p.levelChange, 4);
  p.next();
  p.answer('x');
  p.answer('x');
  p.next();
  p.answer('x');
  assert.equal(p.answer('x').levelChange, 'down');
  assert.equal(p.levelChange, undefined);
});

test('flashcards: a word that was not right comes back once at the end', () => {
  const p = alone([word('w1'), word('w2')], 'flashcards');
  p.answer('x');
  p.answer('y');
  assert.equal(p.left, 2);
  assert.ok(p.next());
  p.answer('la mère');
  assert.ok(p.next());
  assert.equal(p.current!.task.wordId, 'w1');
  p.answer('x');
  p.answer('y');
  assert.equal(p.left, 0);
  assert.ok(!p.next());
  assert.equal(p.toSession('2026-12-07')!.mode, 'flashcards');
});

test('alone: complete only once every task is over; the tasks that count are the ones that are over', () => {
  const p = alone([task('a'), task('b')]);
  p.answer('la mère');
  p.next();
  p.answer('x');
  assert.ok(!p.complete);
  assert.equal(p.answered.length, 1);
  p.answer('y');
  assert.ok(p.complete);
});

test('with Ibis: a task left open after a try counts as not right, and the test mode tells nothing', () => {
  const p = Practice.withIbis('kim', info('learn'));
  p.put(task('a'));
  p.answer('x');
  p.put(task('b'), 'a');
  p.answer('la mère');
  assert.deepEqual(
    p.answered.map((r) => r.attempts.length),
    [1, 1],
  );
  p.finish();
  const s = p.toSession('2026-12-07', { summary: 'Gut', stepId: 's-1' })!;
  assert.deepEqual([s.mode, s.correct, s.total, s.summary, s.stepId], ['tutor', 1, 2, 'Gut', 's-1']);
  assert.equal(s.tasks[1].taskId, 'a');
  assert.deepEqual(p.takeEvents(), []);
});

test('a practice alone raises PracticeFinished once when it ends with answers', () => {
  const p = alone([task('a')]);
  p.answer('la mère');
  p.finish({ subjectName: 'Französisch', covers: '' });
  p.finish({ subjectName: 'Französisch', covers: '' });
  assert.deepEqual(p.takeEvents(), [
    { type: 'PracticeFinished', right: 1, total: 1, mode: 'mixed', subjectName: 'Französisch', covers: '' },
  ]);
  const empty = alone([task('a')]);
  empty.finish({ subjectName: 'Französisch', covers: '' });
  assert.deepEqual(empty.takeEvents(), []);
});

test('a recovered practice with Ibis raises PracticeInterrupted with the way to start it again', () => {
  const p = Practice.withIbis('kim', { ...info('learn'), goalId: 'g-1', topicIds: ['tp-a'] });
  p.put(task('a'));
  p.answer('la mère');
  p.put(task('b'), 'a');
  p.answer('x');
  p.finish(undefined, true);
  assert.deepEqual(p.takeEvents(), [{ type: 'PracticeInterrupted', right: 1, total: 2, start: { topicId: 'tp-a' } }]);

  const again = Practice.withIbis('kim', info('learn'), { again: { goalId: 'g-1', wholeSubject: true } });
  again.put(task('a'));
  again.answer('x');
  again.finish(undefined, true);
  assert.deepEqual(
    again.takeEvents().map((e) => (e as { start?: unknown }).start),
    [{ goalId: 'g-1', wholeSubject: true }],
  );

  const empty = Practice.withIbis('kim', info('learn'));
  empty.finish(undefined, true);
  assert.deepEqual(empty.takeEvents(), []);
});

test('the file keeps everything (round trip), and an old current.json is read', () => {
  const p = alone([word('w1'), word('w2')], 'flashcards');
  p.answer('x');
  p.answer('y');
  p.next();
  const back = Practice.restore('kim', JSON.parse(JSON.stringify(p.toState())));
  assert.deepEqual(back.toState(), p.toState());
  assert.deepEqual([back.info.kind, back.left, back.shownCount], ['alone', 1, 2]);

  const old = {
    subjectId: 'fr',
    mode: 'learn',
    startedAt: '2026-12-01T10:00:00.000Z',
    topicId: 'tp-a',
    again: { topicId: 'tp-a' },
    finished: [{ shownId: 's1', task: task('a'), attempts: [{ ok: true, answer: 'la mère' }], revealed: false }],
    current: null,
  };
  const restored = Practice.restore('kim', old as never);
  assert.deepEqual(
    [restored.info.kind, restored.info.mode, restored.info.topicIds, restored.answered.length],
    ['ibis', 'learn', ['tp-a'], 1],
  );
  assert.deepEqual(restored.extra, { again: { topicId: 'tp-a' } });
});

const topicOf = (id: string, subject = 'fr') => ({ id, subject, name: id, status: 'active' as const, created: '' });

test('with Ibis the subject may change until the first task, and never in a topic practice', () => {
  const free = Practice.withIbis('kim', { ...info('learn'), subjectId: null });
  free.chooseSubject('ma');
  free.chooseSubject('fr');
  assert.equal(free.info.subjectId, 'fr');
  free.put(task('a'));
  assert.throws(() => free.chooseSubject('ma'), /fixed once a task was shown/);
  const topical = Practice.withIbis('kim', { ...info('learn'), topicIds: ['tp-a'] });
  assert.throws(() => topical.chooseSubject('ma'), /about certain topics/);
});

test('a practice allows items of its subject and scope, and what it listed before stays allowed', () => {
  const topics = [topicOf('tp-a'), topicOf('tp-b')];
  const p = Practice.withIbis('kim', { ...info('learn'), topicIds: ['tp-a'] });
  const a = { id: 'a', subject: 'fr', topicId: 'tp-a' };
  const b = { id: 'b', subject: 'fr', topicId: 'tp-b' };
  assert.equal(p.allows(a, 'task', topics), true);
  assert.equal(p.allows(b, 'task', topics), false);
  assert.equal(p.allows({ ...a, subject: 'ma' }, 'task', topics), false);
  p.markListed(['b']);
  assert.equal(p.allows(b, 'task', topics), true);
  const restored = Practice.restore('kim', { ...p.toState(), kind: 'ibis' });
  assert.equal(restored.allows(b, 'task', topics), true);
});

test('a practice of a limited goal allows only what the limit holds, also after a restore; a broken limit holds nothing', () => {
  const topics = [topicOf('tp-a')];
  const p = Practice.withIbis('kim', {
    ...info('learn'),
    topicIds: ['tp-a'],
    limit: { kinds: ['words'], materialIds: ['m-1'] },
  });
  const word = { id: 'w', subject: 'fr', topicId: 'tp-a', materialId: 'm-1' };
  assert.equal(p.allows(word, 'word', topics), true);
  assert.equal(p.allows(word, 'task', topics), false, 'a task is not a word');
  assert.equal(p.allows({ ...word, materialId: 'm-2' }, 'word', topics), false);
  const restored = Practice.restore('kim', { ...p.toState(), kind: 'ibis' });
  assert.deepEqual(restored.scope, { topicIds: ['tp-a'], limit: { kinds: ['words'], materialIds: ['m-1'] } });
  const broken = Practice.restore('kim', { ...p.toState(), kind: 'ibis', limit: { kinds: 'words', tags: [3] } });
  assert.equal(broken.allows(word, 'word', topics), false);
  const old = Practice.restore('kim', { ...p.toState(), kind: 'ibis', limit: undefined });
  assert.equal(old.allows({ ...word, materialId: 'm-2' }, 'task', topics), true, 'an older file had no limit');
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
  const p = Practice.alone('kim', info(), [choice('a'), choice('b')], 2, alwaysZero);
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
  const started = Practice.alone('kim', { ...info(), startedAt: '2026-12-07T10:00:00.000Z' }, [task('a')], 2);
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
