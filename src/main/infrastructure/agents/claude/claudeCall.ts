import type { ClaudeEffort } from '../../../application/abstractions/IClaudeRunner.ts';
import { agentCall } from '../../../application/settings/agentCall.ts';
import { agents } from '../../settings/settings.ts';
import { claudeAgentSetup, claudeEffort } from './ClaudeAgentSetup.ts';

export type ClaudeCallSettings = { model: string; effort?: ClaudeEffort };

export function claudeCall(): ClaudeCallSettings {
  const { model, effort } = agentCall(agents(), claudeAgentSetup());
  const claude = claudeEffort(effort);
  return claude ? { model, effort: claude } : { model };
}
