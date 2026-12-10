// GetSettings.ts – What the settings page shows. Answers while the data folder is missing (then it says so).
import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const GetSettingsQuery = defineQuery<SettingsView>()('GetSettings', schema, { folder: 'none' });

export class GetSettingsQueryHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<SettingsView> {
    return settingsView(this.deps);
  }
}
