import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ mode: z.enum(['kids', 'adults']) });
type Input = z.output<typeof schema>;

export const SetModeCommand = defineCommand<SettingsView>()('SetMode', schema, {
  access: async (_input, context) => ((await context.isFirstStart()) ? undefined : 'parents'),
});

export class SetModeCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    const { settings, password, location, lock } = this.deps;
    if (input.mode === 'kids' && !(await this.deps.access.isFirstStart()) && !(await password.hasPassword()))
      throw new KidError('Lege zuerst ein Eltern-Passwort fest.');
    const wasAdults = settings.isAdults();
    await settings.save({ mode: input.mode });
    if (input.mode === 'adults') await this.deps.mode.adultProfileId();
    await location.refreshLock(input.mode === 'kids' ? await password.fingerprint() : null);
    // Why unlock: the parents are still in their area.
    if (wasAdults && input.mode === 'kids') lock.unlock();
    if (input.mode === 'adults')
      this.deps.jobs
        .approveWaiting(() => this.deps.window.news('inbox'))
        .catch((e) => this.deps.logger.warn('jobs', 'jobs.approveWaiting.failed', {}, e));
    return settingsView(this.deps);
  }
}
