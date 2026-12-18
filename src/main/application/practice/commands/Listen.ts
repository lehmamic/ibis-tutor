import { z } from 'zod';

import type { HeardText } from '../../../../shared/views/languages.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId } from '../../schemas.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { NO_PRACTICE } from '../submitAnswer.ts';
import { practiceKind } from './SubmitAnswer.ts';

const schema = z.object({
  kidId,
  kind: practiceKind,
  // Why: a tap on a task that is gone must not read the next one aloud.
  shownId: filledText(20),
});
type Input = z.output<typeof schema>;

export const ListenCommand = defineCommand<HeardText>()('Listen', schema);

export class ListenCommandHandler implements RequestHandler<Input, HeardText> {
  private readonly deps: Pick<PracticeDeps, 'practices'>;

  constructor(deps: Pick<PracticeDeps, 'practices'>) {
    this.deps = deps;
  }

  async handle({ kidId, kind, shownId }: Input): Promise<HeardText> {
    const practice = await this.deps.practices.load(kidId, kind);
    if (!practice || practice.isDone) throw new KidError(NO_PRACTICE);
    const { lang, lines } = practice.hear(shownId);
    return { lang, lines, ...(practice.playsLeft === undefined ? {} : { playsLeft: practice.playsLeft }) };
  }
}
