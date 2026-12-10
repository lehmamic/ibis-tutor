// SetAutoUpdates.ts – The parents switch automatic updates on or off.
import { z } from 'zod';

import type { UpdateView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { updater } from '../updaterOrFail.ts';

const schema = z.object({ on: z.unknown() });
type Input = z.output<typeof schema>;

export const SetAutoUpdatesCommand = defineCommand<UpdateView>()('SetAutoUpdates', schema, { access: 'parents' });

export class SetAutoUpdatesCommandHandler implements RequestHandler<Input, UpdateView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<UpdateView> {
    return updater(this.deps.updates).setAuto(input.on === true);
  }
}
