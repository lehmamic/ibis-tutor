import { z } from 'zod';

import type { FeedbackRecord } from '../../../domain/feedback/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { feedbackChoices, feedbackId, feedbackText } from '../feedbackSchemas.ts';
import { choicesKept, chosenAttachments, loadSource } from '../sources.ts';

const schema = z.object({ captureId: feedbackId, text: feedbackText, choices: feedbackChoices });
type Input = z.output<typeof schema>;

export const SubmitFeedbackCommand = defineCommand<{ feedbackId: string }>()('SubmitFeedback', schema, {
  folder: 'none',
});

export class SubmitFeedbackCommandHandler implements RequestHandler<Input, { feedbackId: string }> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<{ feedbackId: string }> {
    const source = await loadSource(this.deps, { captureId: input.captureId });
    const attachments = chosenAttachments(source.attachments, input.choices);
    const record: FeedbackRecord = {
      id: source.id,
      status: 'draft',
      createdAt: source.createdAt,
      text: input.text,
      choices: choicesKept(attachments, input.choices),
      details: source.details,
    };
    await this.deps.store.write(record, attachments);
    this.deps.captures.drop(input.captureId);
    this.deps.window.news('feedback');
    this.deps.logger.info('feedback', 'feedback.handedToParents', { kind: input.text.kind });
    return { feedbackId: source.id };
  }
}
