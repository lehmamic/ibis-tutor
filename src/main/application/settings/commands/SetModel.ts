import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { forKid } from '../../schemas.ts';
import { validModel } from '../rules.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ model: z.custom<string>(validModel, forKid('Diesen Modellnamen kennt Claude Code nicht.')) });
type Input = z.output<typeof schema>;

export const SetModelCommand = defineCommand<SettingsView>()('SetModel', schema, { access: 'parents' });

export class SetModelCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    await this.deps.settings.save({ model: input.model });
    return settingsView(this.deps);
  }
}
