// UseDefaultFolder.ts – The chosen data folder is missing: go back to ~/.ibis-tutor. In the kids mode only with the parents'
// password saved with the choice.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const schema = z.object({ password: z.unknown() });
type Input = z.output<typeof schema>;

export const UseDefaultFolderCommand = defineCommand<true>()('UseDefaultFolder', schema, { folder: 'none' });

export class UseDefaultFolderCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    if (!this.deps.location.missing) throw new KidError('Der Datenordner ist da.');
    const lock = this.deps.location.chosenLock();
    if (lock && !(await this.deps.password.matches(lock, String(input.password ?? ''))))
      throw new KidError('Falsches Passwort.');
    await this.deps.location.forgetChosen();
    this.deps.app.restart(200);
    return true;
  }
}
