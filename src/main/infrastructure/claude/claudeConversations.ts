import type { AgentConversationJob, StartConversation } from '../../application/abstractions/IAgentConversations.ts';
import { kidFolder } from '../persistence/storage.ts';
import { claudeModel } from '../settings/settings.ts';
import { type ConversationJob, startConversation } from './claude.ts';

export const CONVERSATION_TOOLS = ['Skill', 'Read'];
export const CONVERSATION_ALLOWED = ['mcp__ibis', 'Skill'];

export const conversationJob = (job: AgentConversationJob, model?: string): ConversationJob => ({
  kind: job.kind,
  instructions: job.instructions,
  folder: kidFolder(job.kidId),
  tools: CONVERSATION_TOOLS,
  allowed: CONVERSATION_ALLOWED,
  mcpConfig: job.mcpConfig,
  model,
  onTurnEnd: job.onTurnEnd,
  onExit: job.onExit,
});

// Why the model is read at every start: a change in the settings counts from the next conversation on.
export const claudeConversations =
  (model: () => string | undefined = claudeModel, start = startConversation): StartConversation =>
  (job) =>
    start(conversationJob(job, model()));
