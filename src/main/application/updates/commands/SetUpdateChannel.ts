// SetUpdateChannel.ts – The parents choose finished versions only, or test versions too.
import { z } from 'zod';

import type { UpdateChannel } from '../../../../shared/contracts/settings.ts';
import type { UpdateView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { updater } from '../updaterOrFail.ts';

const schema = z.object({ channel: z.unknown() });
type Input = z.output<typeof schema>;

export const SetUpdateChannelCommand = defineCommand<UpdateView>()('SetUpdateChannel', schema, { access: 'parents' });

export class SetUpdateChannelCommandHandler implements RequestHandler<Input, UpdateView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<UpdateView> {
    return updater(this.deps.updates).setChannel(input.channel as UpdateChannel);
  }
}
