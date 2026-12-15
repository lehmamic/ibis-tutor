import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ on: z.boolean() });
type Input = z.output<typeof schema>;

export const SetRewardsCommand = defineCommand<SettingsView>()('SetRewards', schema, { access: 'parents' });

export class SetRewardsCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle({ on }: Input): Promise<SettingsView> {
    await this.deps.settings.save({ rewards: on });
    return settingsView(this.deps);
  }
}
