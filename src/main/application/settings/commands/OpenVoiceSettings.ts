import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

// Why no address from outside: the window must not be able to open anything else.
export const OpenVoiceSettingsCommand = defineCommand<{ opened: boolean }>()('OpenVoiceSettings', schema, {
  access: 'parents',
});

export class OpenVoiceSettingsCommandHandler implements RequestHandler<Input, { opened: boolean }> {
  private readonly deps: Pick<SettingsDeps, 'app'>;

  constructor(deps: Pick<SettingsDeps, 'app'>) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<{ opened: boolean }> {
    return { opened: await this.deps.app.openVoiceSettings() };
  }
}
