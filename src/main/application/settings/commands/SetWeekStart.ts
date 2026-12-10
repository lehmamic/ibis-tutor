import { z } from 'zod';

import type { WeekStart } from '../../../../shared/contracts/settings.ts';
import type { SettingsView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { forKid } from '../../schemas.ts';
import { validWeekStart } from '../rules.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ day: z.custom<WeekStart>(validWeekStart, forKid('Diesen Wochentag kennt Ibis nicht.')) });
type Input = z.output<typeof schema>;

export const SetWeekStartCommand = defineCommand<SettingsView>()('SetWeekStart', schema, { access: 'parents' });

export class SetWeekStartCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    await this.deps.settings.save({ weekStart: input.day });
    this.deps.window.news('plan');
    return settingsView(this.deps);
  }
}
