import { z } from 'zod';

import { GAP_LENGTH } from '../../../domain/workspace/SourceNotes.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, requiredText, token } from '../../schemas.ts';
import { queueSourceSearch } from '../queueSourceSearch.ts';
import type { SourceDeps } from '../SourceDeps.ts';

export const requestSourceSearchArgs = {
  subjectId: requiredText(20),
  topicId: filledText(60),
  gap: requiredText(GAP_LENGTH),
};

const schema = z.object({ kidId, token, ...requestSourceSearchArgs });
type Input = z.output<typeof schema>;

export const RequestSourceSearchCommand = defineCommand<string>()('RequestSourceSearch', schema, {
  contentLock: () => true,
});

export class RequestSourceSearchCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: SourceDeps;

  constructor(deps: SourceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, topicId, gap }: Input): Promise<string> {
    const job = await queueSourceSearch(this.deps, kidId, { subjectId, topicId }, { gap }, 'plan');
    return job.id;
  }
}
