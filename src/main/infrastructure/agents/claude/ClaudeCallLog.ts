import type { ILogger } from '../../../application/abstractions/ILogger.ts';
export { STDERR_TAIL_CHARS } from '../shared/agentCallLog.ts';

import { type AgentCall, type CallSettings, type LoggedAgent, startAgentCall } from '../shared/agentCallLog.ts';

const CLAUDE: LoggedAgent = {
  agent: 'claude',
  modelOf: (event) =>
    event.type === 'system' && event.subtype === 'init' && typeof event.model === 'string' ? event.model : undefined,
};

export const startCall = (kind: string, settings: CallSettings, logger?: ILogger): AgentCall =>
  startAgentCall(CLAUDE, kind, settings, logger);
