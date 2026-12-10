// SubmitAnswer.ts – The kid answers the task on the screen, alone or with Ibis. The practice checks it (domain/practice)
// and counts the try; the window only sends the text. Returns what the answer did and, alone, the new screen.
import { z } from 'zod';

import type { PracticeView } from '../../../../shared/views/practice.ts';
import { KidError } from '../../../domain/KidError.ts';
import type { AnswerOutcome } from '../../../domain/practice/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { practiceView } from '../view.ts';

export const NO_PRACTICE = 'Keine Übung offen.';

export const practiceKind = z.enum(['alone', 'ibis']).optional().default('alone');

const schema = z.object({
  kidId,
  kind: practiceKind,
  text: text(200),
  // With Ibis: the practice the answer is for (its start), so an answer never goes to a newer practice.
  startedAt: filledText(40),
  // With Ibis: the task that was on the screen when the kid answered; an answer to a task that is gone is not counted.
  shownId: filledText(20),
});
type Input = z.output<typeof schema>;

export type SubmitAnswerResult = { outcome: AnswerOutcome; view?: PracticeView };

export const SubmitAnswerCommand = defineCommand<SubmitAnswerResult>()('SubmitAnswer', schema);

export class SubmitAnswerCommandHandler implements RequestHandler<Input, SubmitAnswerResult> {
  private readonly deps: Pick<PracticeDeps, 'practices'>;

  constructor(deps: Pick<PracticeDeps, 'practices'>) {
    this.deps = deps;
  }

  async handle({ kidId, kind, text, startedAt, shownId }: Input): Promise<SubmitAnswerResult> {
    const practice = await this.deps.practices.load(kidId, kind);
    if (!practice || practice.isDone || (startedAt && practice.info.startedAt !== startedAt))
      throw new KidError(NO_PRACTICE);
    const current = practice.current;
    const outcome: AnswerOutcome =
      shownId && current?.shownId !== shownId
        ? { counted: false, ok: false, attempt: 0, tries: practice.tries, shownId, over: false }
        : practice.answer(text);
    return { outcome, ...(kind === 'alone' ? { view: practiceView(practice) } : {}) };
  }
}
