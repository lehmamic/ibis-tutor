// LogOut.ts – The parents close their area.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const LogOutCommand = defineCommand<true>()('LogOut', schema);

export class LogOutCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<true> {
    this.deps.lock.lock();
    return Promise.resolve(true);
  }
}
