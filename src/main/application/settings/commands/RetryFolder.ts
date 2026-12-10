// RetryFolder.ts – The chosen data folder is missing: try again (e.g. after plugging in the drive). The app starts again.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const RetryFolderCommand = defineCommand<true>()('RetryFolder', schema, { folder: 'none' });

export class RetryFolderCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<true> {
    if (!this.deps.location.missing) throw new KidError('Der Datenordner ist da.');
    this.deps.app.restart(200);
    return Promise.resolve(true);
  }
}
