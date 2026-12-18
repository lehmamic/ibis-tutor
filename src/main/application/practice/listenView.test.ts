import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FRENCH, heardWord, listeningQuestion } from '../../../../test/fakes/listening.ts';
import { heardWordTask } from '../../domain/content/pick.ts';
import type { Task } from '../../domain/content/types.ts';
import { Practice } from '../../domain/practice/Practice.ts';
import { practiceView as ibisView } from '../ibis/practiceView.ts';
import { practiceView } from './view.ts';

const FOREST = heardWord('w1', 'der Wald', 'la forêt');
const DICTATION = heardWordTask(FOREST, 'hear-write', [FRENCH])!;
const info = (mode: 'learn' | 'test' | 'mixed' = 'mixed') => ({
  mode,
  subjectId: 'fr',
  topicIds: [],
  startedAt: '2026-12-07T10:00:00.000Z',
});
const withIbis = (task: Task, mode: 'learn' | 'test') => {
  const p = Practice.withIbis('kim', info(mode));
  p.put(task);
  return p;
};

test('an open dictation shows that there is something to hear and in which language, neither the text nor the solution', () => {
  const alone = practiceView(Practice.alone('kim', info(), [DICTATION]));
  const ibis = ibisView(withIbis(DICTATION, 'learn'), undefined);
  for (const view of [alone, ibis]) {
    assert.deepEqual(view.task?.listen, { lang: 'fr-FR' });
    assert.equal(view.task?.answerLang, 'fr-FR');
    assert.doesNotMatch(JSON.stringify(view), /forêt|Wald/);
  }
});

test('once the task is over the text is there to read along', () => {
  const p = Practice.alone('kim', info(), [DICTATION]);
  p.answer('la forêt');
  assert.deepEqual(practiceView(p).task?.listen?.transcript, { lang: 'fr-FR', lines: [{ text: 'la forêt' }] });
});

test('a practice test counts the plays and never shows the text', () => {
  const p = withIbis(listeningQuestion('t1', { listen: { lang: 'fr-FR', lines: [{ text: 'Il pleut.' }] } }), 'test');
  p.hear();
  assert.deepEqual(ibisView(p, undefined).task?.listen, { lang: 'fr-FR', playsLeft: 2 });
  p.answer('Lou');
  assert.doesNotMatch(JSON.stringify(ibisView(p, undefined)), /pleut/);
});

test('a task without sound has no listening part', () => {
  const p = Practice.alone('kim', info(), [listeningQuestion('t1', { listen: undefined })]);
  assert.equal('listen' in practiceView(p).task!, false);
});
