// SetTheme.ts – Light, dark or like the computer. The window gets it as prefers-color-scheme (theme/tokens.css).
import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ theme: z.enum(['system', 'light', 'dark']) });
type Input = z.output<typeof schema>;

export const SetThemeCommand = defineCommand<SettingsView>()('SetTheme', schema, { access: 'parents' });

export class SetThemeCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    await this.deps.settings.save({ theme: input.theme });
    this.deps.app.applyTheme(input.theme);
    return settingsView(this.deps);
  }
}
