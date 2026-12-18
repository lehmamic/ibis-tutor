import { z } from 'zod';

import type { ToolsView } from '../../../../shared/views/setup.ts';
import { agentOf } from '../../../domain/agents/agents.ts';
import { AGENT_IDS } from '../../../domain/agents/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { notRunnableYet } from '../messages.ts';

const schema = z.object({ agentId: z.enum(AGENT_IDS) });
type Input = z.output<typeof schema>;

export const ChooseAgentCommand = defineCommand<ToolsView>()('ChooseAgent', schema, {
  // Why not always the parents: at the very first start there is no password yet that could unlock the choice.
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

export class ChooseAgentCommandHandler implements RequestHandler<Input, ToolsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle({ agentId }: Input): Promise<ToolsView> {
    const { settings, setup, agents, runnableAgents } = this.deps;
    if (!runnableAgents.includes(agentId))
      throw new KidError(notRunnableYet(agents.find((a) => a.id === agentId)?.program ?? agentId));
    const list = settings.agents();
    const others = list.filter((agent) => agent.id !== agentId);
    await settings.save({ agents: [{ ...agentOf(list, agentId), enabled: true }, ...others] });
    return setup.agentsChanged();
  }
}
