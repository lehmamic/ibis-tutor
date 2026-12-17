import type { AgentModelChoice } from '../../domain/agents/claudeModels.ts';
import type { AgentEffort, AgentId } from '../../domain/agents/types.ts';

export type { AgentModelChoice };

export interface IAgentSetup {
  readonly id: AgentId;
  readonly label: string;
  readonly defaultModel: string;
  readonly fixedModel: string | null;
  readonly efforts: readonly AgentEffort[];
  models(): Promise<AgentModelChoice[]>;
}
