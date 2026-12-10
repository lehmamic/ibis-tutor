// SetWeekStart.ts – The first day of the week in the calendars (0 = Sunday, 1 = Monday … 6 = Saturday).
import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { validWeekStart } from '../rules.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ day: z.unknown() });
type Input = z.output<typeof schema>;

export const SetWeekStartCommand = defineCommand<SettingsView>()('SetWeekStart', schema, { access: 'parents' });

export class SetWeekStartCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    if (!validWeekStart(input.day)) throw new KidError('Diesen Wochentag kennt Ibis nicht.');
    await this.deps.settings.save({ weekStart: input.day });
    return settingsView(this.deps);
  }
}
