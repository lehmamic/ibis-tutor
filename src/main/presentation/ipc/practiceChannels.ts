import type { PracticeAnswerView, PracticeEndView } from '../../../shared/views/practice.ts';
import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { FinishPracticeCommand } from '../../application/practice/commands/FinishPractice.ts';
import { NextTaskCommand } from '../../application/practice/commands/NextTask.ts';
import { StartPracticeCommand } from '../../application/practice/commands/StartPractice.ts';
import { SubmitAnswerCommand } from '../../application/practice/commands/SubmitAnswer.ts';
import { fields, id, type Register } from './channels.ts';

// Why: the window sends only what the kid did, never a result, stars or a level; the app decides those.
export function registerPracticeChannels(register: Register, mediator: Mediator): void {
  register('practice:start', (kidId, start) => {
    const { subjectId, mode, stepId, goalId, topicId, wholeSubject } = fields(start);
    return mediator.send(StartPracticeCommand, {
      kidId: id(kidId),
      subjectId,
      mode: mode as 'mixed',
      stepId,
      goalId,
      topicId,
      wholeSubject: wholeSubject === true,
    });
  });
  register('practice:answer', async (kidId, text): Promise<PracticeAnswerView> => {
    const { outcome, view } = await mediator.send(SubmitAnswerCommand, { kidId: id(kidId), kind: 'alone', text });
    return {
      view: view!,
      ...(outcome.hint && !outcome.counted ? { hint: outcome.hint } : {}),
      ...(outcome.levelChange ? { levelChange: outcome.levelChange } : {}),
    };
  });
  register('practice:next', (kidId) => mediator.send(NextTaskCommand, { kidId: id(kidId) }));
  register('practice:finish', async (kidId): Promise<PracticeEndView | null> => {
    const done = await mediator.send(FinishPracticeCommand, { kidId: id(kidId), kind: 'alone' });
    return done && { right: done.right, total: done.total, stars: done.stars };
  });
}

export async function recoverPracticeAlone(mediator: Mediator, kidId: string): Promise<boolean> {
  return !!(await mediator.send(FinishPracticeCommand, { kidId, kind: 'alone', recovered: true }));
}
