import type { TutorView } from '../../../shared/views/ibis.ts';
import type { Subject } from '../../domain/kids/types.ts';
import { answerText } from '../../domain/practice/checkTaskAnswer.ts';
import { type Practice, rightFirstTry } from '../../domain/practice/Practice.ts';
import { type RepeatStart, repeatStart } from '../../domain/practice/repeatStart.ts';
import { kidScene } from '../../domain/representations/kidScene.ts';
import { sceneOf } from '../../domain/representations/resolve.ts';
import { NO_SCHOOL_WAY, type SchoolWayOf } from '../../domain/workspace/schoolWays.ts';
import type { PracticePart } from '../abstractions/IIbisSessions.ts';
import { listenPart } from '../practice/listenView.ts';
import { plainText } from './library.ts';

export const ibisMode = (practice: Practice): 'learn' | 'test' => (practice.info.mode === 'test' ? 'test' : 'learn');

function taskView(practice: Practice, schoolWay: SchoolWayOf): TutorView['task'] {
  const r = practice.current;
  if (!r) return undefined;
  const test = ibisMode(practice) === 'test';
  const over = practice.isOver(r),
    last = r.attempts[r.attempts.length - 1];
  const way = over && !test && schoolWay(r.task.wordId ?? r.task.id);
  const scene = r.task.representation ? sceneOf(r.task.representation) : null;
  return {
    shownId: r.shownId,
    topic: r.task.topic,
    level: r.task.level,
    kind: r.task.kind,
    question: r.task.question,
    choices: r.task.choices,
    ...(r.task.answerLang ? { answerLang: r.task.answerLang } : {}),
    ...listenPart(practice),
    graphic: r.task.graphic,
    ...(scene ? { representation: kidScene(scene, over && !test) } : {}),
    ...(!over && !test && last && !last.ok && last.fields ? { wrongFields: last.fields } : {}),
    attempts: r.attempts.length,
    state: !over ? (r.attempts.length ? 'retry' : 'ask') : test ? 'answered' : last?.ok ? 'right' : 'shown',
    appHint: last && !last.ok && !test ? last.hint : undefined,
    ...(over && !test && last?.ok && last.note ? { note: last.note } : {}),
    ...(over && !test && last?.ok && last.diff ? { diff: last.diff } : {}),
    // Why: the view never holds the solution of an open task, and none during a test.
    ...(over && !test ? { solution: r.task.solutions[0], explain: r.task.explain } : {}),
    ...(way ? { schoolWay: way } : {}),
    ...(over && !test && last && !last.ok ? { given: answerText(r.task, last.answer) } : {}),
    ...(practice.waitsForKid ? { waiting: true } : {}),
  };
}

export function practiceView(
  practice: Practice,
  subject: Subject | undefined,
  { summary, schoolWay = NO_SCHOOL_WAY }: { summary?: string; schoolWay?: SchoolWayOf } = {},
): PracticePart {
  const { info } = practice;
  const test = ibisMode(practice) === 'test';
  const done = practice.isDone;
  const runs = practice.over;
  return {
    subject: subject && { id: subject.id, name: subject.name, color: subject.color },
    task: taskView(practice, schoolWay),
    results: test && !done ? runs.map(() => true) : runs.map(rightFirstTry),
    stars: test && !done ? 0 : done && practice.reward ? practice.reward.total : practice.stars,
    ...(done && practice.reward ? { reward: practice.reward.parts } : {}),
    summary,
    mode: ibisMode(practice),
    stepId: info.stepId,
    ...(info.topicIds.length === 1 ? { topicId: info.topicIds[0] } : {}),
    again: repeatStart({
      subjectId: subject?.id,
      stepId: info.stepId,
      goalId: info.goalId,
      topicIds: info.topicIds,
      again: practice.extra.again as RepeatStart | undefined,
    }),
    startedAt: info.startedAt,
    review:
      test && done
        ? practice.finished.map((x) => ({
            question: plainText(x.task.question),
            given: answerText(x.task, x.attempts.at(-1)?.answer ?? ''),
            solution: x.task.solutions[0],
            correct: rightFirstTry(x),
          }))
        : undefined,
  };
}
