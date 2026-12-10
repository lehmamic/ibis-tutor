import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { LoggingDeps } from '../LoggingDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export type SaveLogResult = { saved: boolean };

export const SaveLogCommand = defineCommand<SaveLogResult>()('SaveLog', schema, { access: 'parents', folder: 'none' });

export class SaveLogCommandHandler implements RequestHandler<Input, SaveLogResult> {
  private readonly deps: LoggingDeps;

  constructor(deps: LoggingDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<SaveLogResult> {
    const day = this.deps.clock.today();
    const file = await this.deps.app.saveFileAs(`ibis-tutor-log-${day}.jsonl`);
    if (!file) return { saved: false };
    await this.deps.logs.exportTo(file);
    this.deps.logger.info('settings', 'log.saved');
    return { saved: true };
  }
}
