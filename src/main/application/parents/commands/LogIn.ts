// LogIn.ts – The parents give their password: the right one opens their area for a while.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({ password: z.unknown() });
type Input = z.output<typeof schema>;

export const LogInCommand = defineCommand<boolean>()('LogIn', schema);

export class LogInCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<boolean> {
    const ok = await this.deps.password.check(String(input.password ?? ''));
    if (ok) this.deps.lock.unlock();
    return ok;
  }
}
