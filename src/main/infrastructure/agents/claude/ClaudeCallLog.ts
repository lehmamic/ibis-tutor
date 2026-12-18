import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { type AgentCall, type CallContext, type LoggedAgent, startAgentCall } from '../shared/agentCallLog.ts';
import { toolUseReader } from './claudeToolUse.ts';
import { usageOf } from './claudeUsage.ts';

export { STDERR_TAIL_CHARS } from '../shared/agentCallLog.ts';

const CLAUDE: LoggedAgent = {
  agent: 'claude',
  modelOf: (event) =>
    event.type === 'system' && event.subtype === 'init' && typeof event.model === 'string' ? event.model : undefined,
  usageOf,
  usageCounts: 'turn',
  toolUseReader,
};

export const startCall = (context: CallContext, logger?: ILogger): AgentCall => startAgentCall(CLAUDE, context, logger);
