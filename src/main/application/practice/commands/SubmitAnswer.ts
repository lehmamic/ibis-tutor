import { z } from 'zod';

import type { PracticeAnswerView } from '../../../../shared/views/practice.ts';
import { ANSWER_LENGTH } from '../../../domain/practice/checkTaskAnswer.ts';
import type { AnswerOutcome } from '../../../domain/practice/types.ts';
import { schoolWayOf } from '../../../domain/workspace/schoolWays.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { submitAnswer } from '../submitAnswer.ts';
import { practiceAnswerView } from '../view.ts';

export const practiceKind = z.enum(['alone', 'ibis']).optional().default('alone');

const schema = z.object({
  kidId,
  kind: practiceKind,
  text: text(ANSWER_LENGTH),
  // Why: an answer must never go to a newer practice.
  startedAt: filledText(40),
  // Why: an answer to a task that is gone must not count.
  shownId: filledText(20),
});
type Input = z.output<typeof schema>;

export type SubmitAnswerResult = { outcome: AnswerOutcome; answer?: PracticeAnswerView };

export const SubmitAnswerCommand = defineCommand<SubmitAnswerResult>()('SubmitAnswer', schema);

export class SubmitAnswerCommandHandler implements RequestHandler<Input, SubmitAnswerResult> {
  private readonly deps: Pick<PracticeDeps, 'practices' | 'notes'>;

  constructor(deps: Pick<PracticeDeps, 'practices' | 'notes'>) {
    this.deps = deps;
  }

  async handle({ kidId, kind, text, startedAt, shownId }: Input): Promise<SubmitAnswerResult> {
    const practice = await this.deps.practices.load(kidId, kind);
    const outcome = submitAnswer(practice, { text, startedAt, shownId });
    if (kind !== 'alone' || !practice) return { outcome };
    const schoolWay = schoolWayOf((await this.deps.notes.read(kidId)).list());
    return { outcome, answer: practiceAnswerView(practice, outcome, schoolWay) };
  }
}
