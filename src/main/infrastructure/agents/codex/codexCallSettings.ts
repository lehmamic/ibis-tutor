import { agentOf } from '../../../domain/agents/agents.ts';
import { agents } from '../../settings/settings.ts';
import { type CodexCallSettings, codexEffort } from './codexCall.ts';

// Why no default: which models exist depends on the account, and without a model Codex takes the default of the account.
export function codexCallSettings(): CodexCallSettings {
  const { model, effort } = agentOf(agents(), 'codex');
  const codex = codexEffort(effort);
  return { ...(model ? { model } : {}), ...(codex ? { effort: codex } : {}) };
}
