import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { feedbackId } from '../feedbackSchemas.ts';

const schema = z.object({ feedbackId });
type Input = z.output<typeof schema>;

export const DiscardFeedbackCommand = defineCommand()('DiscardFeedback', schema, { access: 'parents', folder: 'none' });

export class DiscardFeedbackCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    await this.deps.store.remove(input.feedbackId);
    this.deps.window.news('feedback');
  }
}
