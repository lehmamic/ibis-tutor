import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { password } from '../../schemas.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({ password });
type Input = z.output<typeof schema>;

export const SetPasswordCommand = defineCommand<true>()('SetPassword', schema, {
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

export class SetPasswordCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    await this.deps.password.set(input.password);
    if (!this.deps.settings.isAdults()) await this.deps.location.refreshLock(await this.deps.password.fingerprint());
    this.deps.lock.unlock();
    return true;
  }
}
