import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { logKey, MAX_LOG_KEYS } from '../../logging/logSchemas.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';
import { type FeedbackPreview, previewOf } from '../preview.ts';
import { techDetails, UNKNOWN } from '../techDetails.ts';

const schema = z.object({
  page: z
    .string()
    .regex(/^[a-z-]{1,30}$/)
    .catch(UNKNOWN),
  logKeys: z.array(logKey).max(MAX_LOG_KEYS).optional(),
});
type Input = z.output<typeof schema>;

// Why parents for chosen entries: only the log viewer picks them, and it is open to the parents only.
export const PrepareFeedbackCommand = defineCommand<FeedbackPreview>()('PrepareFeedback', schema, {
  folder: 'none',
  access: (input) => (input.logKeys ? 'parents' : undefined),
});

export class PrepareFeedbackCommandHandler implements RequestHandler<Input, FeedbackPreview> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<FeedbackPreview> {
    const { desk, logs, clock, captures, ids, logger } = this.deps;
    const now = new Date(clock.now());
    const [screenshot, log] = await Promise.all([
      desk.captureWindow().catch((e: unknown) => {
        logger.warn('feedback', 'feedback.screenshot.failed', {}, e);
        return null;
      }),
      (input.logKeys ? logs.excerptOf(input.logKeys, now) : logs.excerpt(now)).catch((e: unknown) => {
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
