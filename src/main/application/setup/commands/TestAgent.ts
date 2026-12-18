import { z } from 'zod';

import type { AgentTestResult } from '../../../../shared/views/setup.ts';
import { AGENT_IDS } from '../../../domain/agents/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({ agentId: z.enum(AGENT_IDS) });
type Input = z.output<typeof schema>;

export const TestAgentCommand = defineCommand<AgentTestResult>()('TestAgent', schema, {
  // Why: the test call uses the parents' account, like the setup steps.
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

export class TestAgentCommandHandler implements RequestHandler<Input, AgentTestResult> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<AgentTestResult> {
    return this.deps.setup.testCall(input.agentId);
  }
}
