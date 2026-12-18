import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import { AnswerLessonQuestionCommand } from './AnswerLessonQuestion.ts';

const answer = (w: ReturnType<typeof lessonWorld>, block: number, text: string) =>
  w.mediator.send(AnswerLessonQuestionCommand, { kidId: KID, lessonId: 'ls-1', block, answer: text });

test('the app checks an answer at once and unlocks the next question only after a right one', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  assert.deepEqual(await answer(w, 1, 'le père'), { correct: false, open: 1 });
  await assert.rejects(answer(w, 3, 'le père'), /offene Frage/);
  assert.deepEqual(await answer(w, 1, 'la mère'), { correct: true, explain: 'Mutter heisst la mère.', open: 3 });
  assert.deepEqual(await answer(w, 3, 'le père'), { correct: true, explain: 'Vater heisst le père.', open: null });
  assert.deepEqual(w.lessons.of(KID)[0].progress.solved, [1, 3]);
  assert.deepEqual(
    w.raised().map((e) => [e.type, (e as { correct?: boolean }).correct]),
    [
      ['LessonAnswered', false],
      ['LessonAnswered', true],
      ['LessonAnswered', true],
    ],
  );
});

test('a block that is no question is refused', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  await assert.rejects(answer(w, 0, 'x'), /Diese Frage gibt es nicht/);
});

test('the rules of the language at the subject decide what is only a slip', async () => {
  const w = lessonWorld();
  const [text, question] = newLesson('ls-1').blocks;
  const russian = { ...question, solutions: ['ёж'], answerLang: 'ru-RU' } as typeof question;
  w.lessons.files.set(KID, [
    { ...newLesson('ls-1', { blocks: [text, russian] }), status: 'ready', progress: { solved: [] } },
  ]);
  assert.equal((await answer(w, 1, 'еж')).correct, false);
  w.subjects.subjects[0].languages = [
    { tag: 'ru-RU', name: 'Russisch', form: ['letters'], equalLetters: [['ё', 'е']] },
  ];
  assert.equal((await answer(w, 1, 'еж')).correct, true);
});
