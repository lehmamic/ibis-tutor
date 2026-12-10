import { z } from 'zod';

import { issueUrl } from '../../../domain/feedback/issueUrl.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { feedbackId } from '../feedbackSchemas.ts';
import { FEEDBACK_GONE } from '../sources.ts';

export const NO_SCREENSHOT = 'Bei diesem Feedback ist kein Bildschirmfoto dabei.';

const schema = z.object({ feedbackId, what: z.enum(['text', 'image']) });
type Input = z.output<typeof schema>;

export const CopyFeedbackCommand = defineCommand()('CopyFeedback', schema, { access: 'parents', folder: 'none' });

export class CopyFeedbackCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    const stored = await this.deps.store.read(input.feedbackId);
    if (!stored) throw new KidError(FEEDBACK_GONE);
    const { record, attachments } = stored;
    if (input.what === 'image') {
      if (!attachments.screenshot) throw new KidError(NO_SCREENSHOT);
      return await this.deps.desk.copyImage(attachments.screenshot);
    }
    const details = record.details.filter((d) => record.choices.details.includes(d.key));
    await this.deps.desk.copyText(issueUrl({ text: record.text, details, log: attachments.log }).fullText);
  }
}
