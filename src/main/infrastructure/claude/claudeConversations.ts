import type { AgentConversationJob, StartConversation } from '../../application/abstractions/IAgentConversations.ts';
import { claudeCall, type ClaudeCallSettings } from '../agents/claude/claudeCall.ts';
import { kidFolder } from '../persistence/storage.ts';
import { type ConversationJob, startConversation } from './claude.ts';

export const CONVERSATION_TOOLS = ['Skill', 'Read'];
export const CONVERSATION_ALLOWED = ['mcp__ibis', 'Skill'];

export const conversationJob = (job: AgentConversationJob, call?: ClaudeCallSettings): ConversationJob => ({
  kind: job.kind,
  instructions: job.instructions,
  folder: kidFolder(job.kidId),
  tools: CONVERSATION_TOOLS,
  allowed: CONVERSATION_ALLOWED,
  mcpConfig: job.mcpConfig,
  ...call,
  onTurnEnd: job.onTurnEnd,
  onExit: job.onExit,
});

// Why the call is read at every start: a change in the settings counts from the next conversation on.
export const claudeConversations =
  (call: () => ClaudeCallSettings = claudeCall, start = startConversation): StartConversation =>
  (job) =>
    start(conversationJob(job, call()));
