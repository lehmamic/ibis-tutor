import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, text, textOr } from '../../schemas.ts';
import type { LoggingDeps } from '../LoggingDeps.ts';

export const RENDERER_ERROR_KINDS = ['error', 'unhandledrejection', 'render'] as const;
export const MAX_REPORTS_PER_MINUTE = 20;
const MINUTE_MS = 60_000;

const schema = z.object({
  kind: z.enum(RENDERER_ERROR_KINDS).catch('error'),
  name: textOr(100, 'Error'),
  message: text(500),
  stack: filledText(4000),
});
type Input = z.output<typeof schema>;

export const ReportRendererErrorCommand = defineCommand()('ReportRendererError', schema, { folder: 'none' });

export class ReportRendererErrorCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: LoggingDeps;
  #windowStart = 0;
  #reports = 0;
  #dropped = 0;

  constructor(deps: LoggingDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    const now = Date.parse(this.deps.clock.now());
    if (now - this.#windowStart >= MINUTE_MS) {
      if (this.#dropped) this.deps.logger.warn('renderer', 'renderer.reports.dropped', { count: this.#dropped });
      this.#windowStart = now;
      this.#reports = 0;
      this.#dropped = 0;
    }
    if (++this.#reports > MAX_REPORTS_PER_MINUTE) {
      this.#dropped++;
      return;
    }
    const error = { name: input.name, message: input.message, stack: input.stack };
    this.deps.logger.error('renderer', `renderer.${input.kind}`, {}, error);
  }
}
