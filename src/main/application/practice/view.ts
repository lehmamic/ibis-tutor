import type { PracticeAnswerView, PracticeTaskView, PracticeView } from '../../../shared/views/practice.ts';
import { hintSteps } from '../../domain/content/hintSteps.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { rightFirstTry, starsOf } from '../../domain/practice/Practice.ts';
import type { AnswerOutcome } from '../../domain/practice/types.ts';
import { kidScene } from '../../domain/representations/kidScene.ts';
import { sceneOf } from '../../domain/representations/resolve.ts';
import { NO_SCHOOL_WAY, type SchoolWayOf } from '../../domain/workspace/schoolWays.ts';
import { listenPart } from './listenView.ts';

export function practiceView(practice: Practice, schoolWay: SchoolWayOf = NO_SCHOOL_WAY): PracticeView {
  const run = practice.current;
  const over = practice.over;
  let task: PracticeTaskView | undefined;
  if (run) {
    const done = practice.isOver(run);
    const last = run.attempts.at(-1);
    const right = done && !!last?.ok;
    const t = run.task;
    const way = done && schoolWay(t.wordId ?? t.id);
    const hints = hintSteps(t.hint);
    const scene = t.representation ? sceneOf(t.representation) : null;
    task = {
      taskId: t.id,
      topic: t.topic,
      level: t.level,
      kind: t.kind,
      question: t.question,
      ...(t.choices ? { choices: t.choices } : {}),
      ...(t.answerLang ? { answerLang: t.answerLang } : {}),
      ...listenPart(practice),
      ...(t.graphic ? { graphic: t.graphic } : {}),
      ...(scene ? { representation: kidScene(scene, done) } : {}),
      ...(t.original && !scene ? { original: true as const } : {}),
      ...(!done && last && !last.ok && last.fields ? { wrongFields: last.fields } : {}),
      ...(hints.length ? { hints } : {}),
      attempts: run.attempts.length,
      state: !done ? (run.attempts.length ? 'retry' : 'ask') : right ? 'right' : 'shown',
      ...(last && !last.ok && last.hint ? { appHint: last.hint } : {}),
      ...(right ? { stars: starsOf(run) } : {}),
      ...(right && last.note ? { note: last.note } : {}),
      ...(right && last.diff ? { diff: last.diff } : {}),
      ...(done ? { solution: t.solutions[0], explain: t.explain } : {}),
      ...(way ? { schoolWay: way } : {}),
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

export function practiceAnswerView(
  practice: Practice,
  outcome: AnswerOutcome,
  schoolWay?: SchoolWayOf,
): PracticeAnswerView {
  return {
    view: practiceView(practice, schoolWay),
    ...(outcome.hint && !outcome.counted ? { hint: outcome.hint } : {}),
  };
}
