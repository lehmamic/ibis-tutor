// CheckForUpdates.ts – The parents look for a newer version now.
import { z } from 'zod';

import type { UpdateView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { updater } from '../updaterOrFail.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const CheckForUpdatesCommand = defineCommand<UpdateView>()('CheckForUpdates', schema, { access: 'parents' });

export class CheckForUpdatesCommandHandler implements RequestHandler<Input, UpdateView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<UpdateView> {
    return updater(this.deps.updates).checkNow();
  }
}
