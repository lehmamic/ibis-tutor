import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeTask } from '../../domain/practice/types.ts';
import { practiceView } from './practiceView.ts';

test('«Nochmals» starts the same practice again, and the end screen carries the summary', () => {
  const again = { stepId: 's-1', wholeSubject: true };
  const p = Practice.withIbis(
    'kim',
    { mode: 'learn', subjectId: 'fr', topicIds: [], startedAt: '2026-12-07T10:00:00.000Z', stepId: 's-1' },
    { again },
  );
  const subject = { id: 'fr', name: 'Französisch', color: '#123456' } as never;
  const view = practiceView(p, subject);
  assert.deepEqual(view.again, again);
  assert.equal(view.subject?.name, 'Französisch');
  assert.equal(view.summary, undefined);
  p.finish();
  assert.equal(practiceView(p, subject, { summary: 'Gut geübt.' }).summary, 'Gut geübt.');
});

test('without a saved start «Nochmals» falls back to the step, else one topic, else the goal, else the subject', () => {
  const again = (info: { stepId?: string; goalId?: string; topicIds: string[] }) =>
    practiceView(
      Practice.withIbis('kim', { mode: 'learn', subjectId: 'fr', startedAt: '2026-12-07T10:00:00.000Z', ...info }),
      { id: 'fr', name: 'Französisch' } as never,
    ).again;
  assert.deepEqual(again({ stepId: 's-1', topicIds: ['tp-a'] }), { stepId: 's-1' });
  assert.deepEqual(again({ topicIds: ['tp-a'] }), { topicId: 'tp-a' });
  assert.deepEqual(again({ topicIds: ['tp-a', 'tp-b'] }), { subjectId: 'fr' });
  assert.deepEqual(again({ goalId: 'g-1', topicIds: ['tp-a', 'tp-b'] }), { goalId: 'g-1' });
});

const word: PracticeTask = {
  id: 't-1',
  subject: 'fr',
  topic: 'Familie',
  level: 2,
  kind: 'word',
  question: ['die Mutter'],
  solutions: ['la mère'],
  explain: 'mère ist weiblich.',
  hint: '',
};

const withIbis = (mode: 'learn' | 'test') =>
  Practice.withIbis('kim', { mode, subjectId: 'fr', topicIds: [], startedAt: '2026-12-10T10:00:00.000Z' });

test('after the last wrong try the kid sees their answer next to the solution, and the task waits', () => {
  const p = withIbis('learn');
  p.put(word);
  p.answer('le mère');
  assert.deepEqual(
    [practiceView(p, undefined).task?.given, practiceView(p, undefined).task?.waiting],
    [undefined, undefined],
  );
  p.answer('la mer');
  p.answer('la mere');
  const task = practiceView(p, undefined).task!;
  assert.deepEqual([task.state, task.given, task.solution, task.waiting], ['shown', 'la mere', 'la mère', true]);

  p.put({ ...word, id: 't-2', solutions: ['le père'] });
  const view = practiceView(p, undefined);
  assert.equal(view.task?.shownId, 's1');
  assert.ok(!JSON.stringify(view).includes('le père'));
  p.moveOn();
  assert.deepEqual(
    [practiceView(p, undefined).task?.shownId, practiceView(p, undefined).task?.waiting],
    ['s2', undefined],
  );
});

test('a right answer and the test mode show no given answer and do not wait', () => {
  const p = withIbis('learn');
  p.put(word);
  p.answer('x');
  p.answer('la mère');
  assert.deepEqual(
    [practiceView(p, undefined).task?.given, practiceView(p, undefined).task?.waiting],
    [undefined, undefined],
  );

  const exam = withIbis('test');
  exam.put(word);
  exam.answer('x');
  const task = practiceView(exam, undefined).task!;
  assert.deepEqual(
    [task.state, task.given, task.waiting, task.solution],
    ['answered', undefined, undefined, undefined],
  );
});

test('a right answer with a small form slip shows the note and the diff, never in the test mode', () => {
  const p = withIbis('learn');
  p.put({ ...word, solutions: ['la sœur'] });
  p.answer('la soeur');
  const task = practiceView(p, undefined).task!;
  assert.deepEqual([task.state, task.note], ['right', 'Achte noch auf das œ (o und e zusammen).']);
  assert.ok(task.diff);

  const exam = withIbis('test');
  exam.put({ ...word, solutions: ['la sœur'] });
  exam.answer('la soeur');
  const hidden = practiceView(exam, undefined).task!;
  assert.deepEqual([hidden.note, hidden.diff], [undefined, undefined]);
});

test('the way from school shows once the task is over, never in a test', () => {
  const schoolWay = () => 'Mit dem Zahlenstrahl.';
  const way = (p: Practice) => practiceView(p, undefined, { schoolWay }).task?.schoolWay;
  const learn = withIbis('learn');
  learn.put(word);
  assert.equal(way(learn), undefined);
  learn.answer('la mère');
  assert.equal(way(learn), 'Mit dem Zahlenstrahl.');
  const exam = withIbis('test');
  exam.put(word);
  exam.answer('la mère');
  assert.equal(way(exam), undefined);
});
