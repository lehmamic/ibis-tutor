import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { type FeedbackPreview, previewOf } from '../preview.ts';
import { techDetails, UNKNOWN } from '../techDetails.ts';

const schema = z.object({
  page: z
    .string()
    .regex(/^[a-z-]{1,30}$/)
    .catch(UNKNOWN),
});
type Input = z.output<typeof schema>;

export const PrepareFeedbackCommand = defineCommand<FeedbackPreview>()('PrepareFeedback', schema, { folder: 'none' });

export class PrepareFeedbackCommandHandler implements RequestHandler<Input, FeedbackPreview> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<FeedbackPreview> {
    const { desk, logs, clock, captures, ids, logger } = this.deps;
    const [screenshot, log] = await Promise.all([
      desk.captureWindow().catch((e: unknown) => {
        logger.warn('feedback', 'feedback.screenshot.failed', {}, e);
        return null;
      }),
      logs.excerpt(new Date(clock.now())).catch((e: unknown) => {
        logger.warn('feedback', 'feedback.logExcerpt.failed', {}, e);
        return '';
      }),
    ]);
    const details = techDetails(this.deps, input.page);
    const captureId = ids.newId('fb');
    captures.keep(captureId, { screenshot, log, details });
    return previewOf({ captureId }, { screenshot, log }, details);
  }
}
