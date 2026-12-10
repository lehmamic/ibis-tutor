import { z } from 'zod';

import type { ToolsView } from '../../../../shared/views/setup.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

// Why open to everyone: the Ibis panel uses it to say why Ibis is missing.
export const CheckSetupQuery = defineQuery<ToolsView>()('CheckSetup', schema);

export class CheckSetupQueryHandler implements RequestHandler<Input, ToolsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<ToolsView> {
    return this.deps.setup.check();
  }
}
