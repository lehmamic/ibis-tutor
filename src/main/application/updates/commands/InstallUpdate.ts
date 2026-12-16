import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { installBlocker } from '../installBlocker.ts';
import { updater } from '../updaterOrFail.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const InstallUpdateCommand = defineCommand<true>()('InstallUpdate', schema, {
  access: (_input, context) => (context.updateReady() ? undefined : 'parents'),
});

export class InstallUpdateCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<true> {
    const { jobs, location } = this.deps;
    await updater(this.deps.updates).install(() => installBlocker(jobs, location));
    return true;
  }
}
