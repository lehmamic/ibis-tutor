import type { IAgentSetup } from '../../../application/abstractions/IAgentSetup.ts';
import type { ClaudeEffort } from '../../../application/abstractions/IClaudeRunner.ts';
import { validModelName } from '../../../domain/agents/agents.ts';
import { CLAUDE_DEFAULT_MODEL, CLAUDE_MODELS } from '../../../domain/agents/claudeModels.ts';
import { AGENT_EFFORTS, type AgentEffort } from '../../../domain/agents/types.ts';

const CLAUDE_EFFORTS: Record<AgentEffort, ClaudeEffort> = { low: 'low', normal: 'medium', high: 'high' };

export const claudeEffort = (effort: AgentEffort | undefined): ClaudeEffort | undefined =>
  effort ? CLAUDE_EFFORTS[effort] : undefined;

export function claudeAgentSetup(env: NodeJS.ProcessEnv = process.env): IAgentSetup {
  const fixed = env.IBIS_TUTOR_MODEL;
  return {
    id: 'claude',
    label: 'Claude',
    defaultModel: CLAUDE_DEFAULT_MODEL,
    fixedModel: fixed && validModelName(fixed) ? fixed : null,
    efforts: AGENT_EFFORTS,
    models: async () => [...CLAUDE_MODELS],
  };
}
