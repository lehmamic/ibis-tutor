import { z } from 'zod';

import type { AgentUsage } from '../../../../shared/views/setup.ts';
import { AGENT_IDS } from '../../../domain/agents/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({ agentId: z.enum(AGENT_IDS) });
type Input = z.output<typeof schema>;

// Why a command although it only reads: it starts the agent's program, and a query starts none.
export const CheckAgentUsageCommand = defineCommand<AgentUsage>()('CheckAgentUsage', schema, {
  // Why: the quota belongs to the parents' account, like the setup steps.
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

export class CheckAgentUsageCommandHandler implements RequestHandler<Input, AgentUsage> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<AgentUsage> {
    return this.deps.setup.usage(input.agentId);
  }
}
