// SetMode.ts – Kids or adults. The very first start (no mode, no kids, no password) may choose without a password;
// later only the parents, and the kids mode needs a password first. Adults learn with their own profile, and the
// material that waits is taken over (they approve their own).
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
    if (wasAdults && input.mode === 'kids') lock.unlock(); // the parents are still in their area
    if (input.mode === 'adults') this.deps.jobs.approveWaiting(() => this.deps.window.news('inbox')).catch(() => {});
    return settingsView(this.deps);
  }
}
