import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ on: z.boolean() });
type Input = z.output<typeof schema>;

export const SetSourceSearchCommand = defineCommand<SettingsView>()('SetSourceSearch', schema, { access: 'parents' });

export class SetSourceSearchCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle({ on }: Input): Promise<SettingsView> {
    await this.deps.settings.save({ sourceSearch: on });
    return settingsView(this.deps);
  }
}
