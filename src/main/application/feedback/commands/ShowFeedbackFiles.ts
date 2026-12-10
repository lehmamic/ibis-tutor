import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { feedbackId } from '../feedbackSchemas.ts';
import { FEEDBACK_GONE } from '../sources.ts';

const schema = z.object({ feedbackId });
type Input = z.output<typeof schema>;

export const ShowFeedbackFilesCommand = defineCommand()('ShowFeedbackFiles', schema, {
  access: 'parents',
  folder: 'none',
});

export class ShowFeedbackFilesCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    if (!(await this.deps.store.read(input.feedbackId))) throw new KidError(FEEDBACK_GONE);
    this.deps.desk.showFolder(this.deps.store.folderOf(input.feedbackId));
  }
}
