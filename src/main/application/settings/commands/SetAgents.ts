import { z } from 'zod';

import type { AgentView } from '../../../../shared/views/settings.ts';
import { validModelName } from '../../../domain/agents/agents.ts';
import { AGENT_EFFORTS, AGENT_IDS, type AgentId, type AgentSettings } from '../../../domain/agents/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { forKid } from '../../schemas.ts';
import { NO_RUNNABLE_AGENT } from '../../setup/messages.ts';
import { agentsView } from '../agentsView.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const agent = z.object({
  id: z.enum(AGENT_IDS),
  enabled: z.boolean(),
  model: z.custom<string>(validModelName, forKid('Diesen Modellnamen kennt Ibis nicht.')).optional(),
  effort: z.enum(AGENT_EFFORTS).optional(),
  jobs: z.boolean().optional(),
});

const schema = z.object({
  agents: z
    .array(agent)
    .min(1)
    .refine((list) => new Set(list.map((a) => a.id)).size === list.length, forKid('Jeder Agent kommt nur einmal vor.'))
    .refine((list) => list.some((a) => a.enabled), forKid('Mindestens ein Agent muss eingeschaltet sein.')),
});
type Input = z.output<typeof schema>;

export const SetAgentsCommand = defineCommand<AgentView[]>()('SetAgents', schema, { access: 'parents' });

export class SetAgentsCommandHandler implements RequestHandler<Input, AgentView[]> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<AgentView[]> {
    const works = (id: AgentId) => this.deps.runnableAgents.includes(id);
    if (!input.agents.some((a) => a.enabled && works(a.id))) throw new KidError(NO_RUNNABLE_AGENT);
    const saved = this.deps.settings.agents();
    // Why the saved «jobs» stays: the window does not show it yet, and a save must not lose it.
    const agents: AgentSettings[] = input.agents.map((a) => {
      const jobs = a.jobs ?? saved.find((s) => s.id === a.id)?.jobs;
      return jobs === undefined ? a : { ...a, jobs };
    });
    await this.deps.settings.save({ agents });
    this.deps.setup.agentsChanged();
    return agentsView(this.deps);
  }
}
