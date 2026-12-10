// GetSetup.ts – Is Claude Code there and logged in, and Python for the skills (the last check).
import { z } from 'zod';

import type { ToolsView } from '../../../../shared/views/setup.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const GetSetupQuery = defineQuery<ToolsView>()('GetSetup', schema);

export class GetSetupQueryHandler implements RequestHandler<Input, ToolsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<ToolsView> {
    return Promise.resolve(this.deps.setup.view());
  }
}
