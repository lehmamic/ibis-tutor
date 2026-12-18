import { agentCall } from '../../../application/settings/agentCall.ts';
import { agents } from '../../settings/settings.ts';
import { codexAgentSetup } from './CodexAgentSetup.ts';
import { type CodexCallSettings, codexEffort } from './codexCall.ts';

export function codexCallSettings(): CodexCallSettings {
  const { model, effort } = agentCall(agents(), codexAgentSetup());
  const codex = codexEffort(effort);
  return codex ? { model, effort: codex } : { model };
}
