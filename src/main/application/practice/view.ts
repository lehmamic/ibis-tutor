// view.ts – The screen of a practice alone (PracticeView), made from the running practice. The solution of a task
// shows only once the task is over.
import type { PracticeTaskView, PracticeView } from '../../../shared/views/practice.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { rightFirstTry, starsOf } from '../../domain/practice/Practice.ts';

export function practiceView(practice: Practice): PracticeView {
  const run = practice.current;
  const over = practice.over;
  let task: PracticeTaskView | undefined;
  if (run) {
    const done = practice.isOver(run);
    const last = run.attempts.at(-1);
    const right = done && !!last?.ok;
    const t = run.task;
    task = {
      topic: t.topic,
      level: t.level,
      kind: t.kind,
      question: t.question,
      ...(t.choices ? { choices: t.choices } : {}),
      ...(t.graphic ? { graphic: t.graphic } : {}),
      ...(t.hint ? { hint: t.hint } : {}),
      attempts: run.attempts.length,
      state: !done ? (run.attempts.length ? 'retry' : 'ask') : right ? 'right' : 'shown',
      ...(last && !last.ok && last.hint ? { appHint: last.hint } : {}),
      ...(right ? { stars: starsOf(run) } : {}),
      ...(done ? { solution: t.solutions[0], explain: t.explain } : {}),
    };
  }
  const index = practice.finished.length;
  return {
    subjectId: practice.info.subjectId ?? '',
    mode: practice.info.mode === 'flashcards' ? 'flashcards' : 'mixed',
    index,
    total: index + (run ? 1 : 0) + practice.left,
    results: over.map((r) => rightFirstTry(r)),
    stars: practice.stars,
    ...(task ? { task } : {}),
    hasNext: practice.left > 0,
    complete: practice.complete,
  };
}
