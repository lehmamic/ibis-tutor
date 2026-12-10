import { z } from 'zod';

import { RENDERER_STARTUP_MARKS } from '../../abstractions/IStartupTimeline.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { LoggingDeps } from '../LoggingDeps.ts';

const schema = z.object({ mark: z.enum(RENDERER_STARTUP_MARKS) });
type Input = z.output<typeof schema>;

export const MarkStartupCommand = defineCommand()('MarkStartup', schema, { folder: 'none' });

export class MarkStartupCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: LoggingDeps;

  constructor(deps: LoggingDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    this.deps.startup.mark(`renderer.${input.mark}`);
  }
}
