// InstallUpdate.ts – Restart with the new version. A downloaded update may be installed by everyone; one that was only
// found (auto updates off) needs the parents. The updater checks right before the restart that no job of Claude
// is cut off, and stops Ibis (a running practice goes on after the restart).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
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
    await updater(this.deps.updates).install();
    return true;
  }
}
