import { z } from 'zod';

import type { FeedbackChoices, FeedbackText } from '../../../domain/feedback/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { feedbackId } from '../feedbackSchemas.ts';
import { type FeedbackPreview, previewOf } from '../preview.ts';
import { FEEDBACK_GONE } from '../sources.ts';

const schema = z.object({ feedbackId });
type Input = z.output<typeof schema>;

export type FeedbackDraftView = FeedbackPreview & {
  source: { feedbackId: string };
  text: FeedbackText;
  choices: FeedbackChoices;
  createdAt: string;
};

export const GetFeedbackDraftQuery = defineQuery<FeedbackDraftView>()('GetFeedbackDraft', schema, {
  access: 'parents',
  folder: 'none',
});

export class GetFeedbackDraftQueryHandler implements RequestHandler<Input, FeedbackDraftView> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<FeedbackDraftView> {
    const stored = await this.deps.store.read(input.feedbackId);
    if (!stored || stored.record.status !== 'draft') throw new KidError(FEEDBACK_GONE);
    const { record, attachments } = stored;
    const source = { feedbackId: record.id };
    return {
      ...previewOf(source, attachments, record.details),
      source,
      text: record.text,
      choices: record.choices,
      createdAt: record.createdAt,
    };
  }
}
