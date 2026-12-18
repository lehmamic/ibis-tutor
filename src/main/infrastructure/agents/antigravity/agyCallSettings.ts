import { agentCall } from '../../../application/settings/agentCall.ts';
import { agents } from '../../settings/settings.ts';
import { agyEffort } from './agyArgs.ts';
import type { AgyCallSettings } from './agyCall.ts';
import { antigravityAgentSetup } from './AntigravityAgentSetup.ts';

export function agyCallSettings(): AgyCallSettings {
  const { model, effort } = agentCall(agents(), antigravityAgentSetup());
  const agy = agyEffort(effort);
  return agy ? { model, effort: agy } : { model };
}
