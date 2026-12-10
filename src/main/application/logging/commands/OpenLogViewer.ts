import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { LoggingDeps } from '../LoggingDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const OpenLogViewerCommand = defineCommand()('OpenLogViewer', schema, { access: 'parents', folder: 'none' });

export class OpenLogViewerCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: LoggingDeps;

  constructor(deps: LoggingDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<void> {
    this.deps.viewer.showLogViewer();
  }
}
