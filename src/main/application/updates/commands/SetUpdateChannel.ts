import { z } from 'zod';

import { UPDATE_CHANNELS, type UpdateChannel } from '../../../../shared/contracts/settings.ts';
import type { UpdateView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { forKid } from '../../schemas.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { updater } from '../updaterOrFail.ts';

const isChannel = (c: unknown): c is UpdateChannel => UPDATE_CHANNELS.includes(c as UpdateChannel);

const schema = z.object({ channel: z.custom<UpdateChannel>(isChannel, forKid('Unbekannter Kanal.')) });
type Input = z.output<typeof schema>;

export const SetUpdateChannelCommand = defineCommand<UpdateView>()('SetUpdateChannel', schema, { access: 'parents' });

export class SetUpdateChannelCommandHandler implements RequestHandler<Input, UpdateView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<UpdateView> {
    return updater(this.deps.updates).setChannel(input.channel);
  }
}
