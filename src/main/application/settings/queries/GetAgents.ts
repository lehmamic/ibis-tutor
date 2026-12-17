import { z } from 'zod';

import type { AgentView } from '../../../../shared/views/settings.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { agentsView } from '../agentsView.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const GetAgentsQuery = defineQuery<AgentView[]>()('GetAgents', schema, { folder: 'none' });

export class GetAgentsQueryHandler implements RequestHandler<Input, AgentView[]> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<AgentView[]> {
    return agentsView(this.deps);
  }
}
