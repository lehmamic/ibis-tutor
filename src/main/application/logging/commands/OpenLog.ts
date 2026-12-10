import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { LoggingDeps } from '../LoggingDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const OpenLogCommand = defineCommand()('OpenLog', schema, { access: 'parents', folder: 'none' });

export class OpenLogCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: LoggingDeps;

  constructor(deps: LoggingDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<void> {
    this.deps.opener.open(this.deps.logs.folder());
  }
}
