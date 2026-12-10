import { z } from 'zod';

import type { PracticeView } from '../../../../shared/views/practice.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { NO_PRACTICE } from '../submitAnswer.ts';
import { practiceView } from '../view.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const NextTaskCommand = defineCommand<PracticeView>()('NextTask', schema);

export class NextTaskCommandHandler implements RequestHandler<Input, PracticeView> {
  private readonly deps: Pick<PracticeDeps, 'practices'>;

  constructor(deps: Pick<PracticeDeps, 'practices'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<PracticeView> {
    const practice = await this.deps.practices.load(kidId, 'alone');
    if (!practice || practice.isDone) throw new KidError(NO_PRACTICE);
    practice.next();
    return practiceView(practice);
  }
}
