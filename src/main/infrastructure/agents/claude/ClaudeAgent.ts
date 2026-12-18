import type {
  AgentAccess,
  AgentCapabilities,
  AgentConversationJob,
  AgentReply,
  AgentSession,
  AgentTask,
  IAgent,
} from '../../../application/abstractions/IAgent.ts';
import type { IAgentWording } from '../../../application/abstractions/IAgentWording.ts';
import { AGENT_EFFORTS } from '../../../domain/agents/types.ts';
import { kidFolder } from '../../persistence/storage.ts';
import { claudeEffort } from './ClaudeAgentSetup.ts';
import { askClaude, type AskOptions } from './claudeAsk.ts';
import { claudeCall, type ClaudeCallSettings } from './claudeCall.ts';
import { type ConversationOptions, startConversation } from './claudeConversation.ts';
import { claudeWording } from './claudeWording.ts';

export const CLAUDE_CAPABILITIES: AgentCapabilities = {
  oneShotJson: true,
  multiTurn: true,
  appTools: 'http',
  skills: true,
  web: true,
  effortLevels: AGENT_EFFORTS,
  limitEvents: true,
};

export type ClaudeAgentDeps = {
  ask?: (options: AskOptions) => Promise<AgentReply>;
  converse?: (options: ConversationOptions) => AgentSession;
  call?: () => ClaudeCallSettings;
  skillScripts?: () => boolean;
};

const withoutScripts = ({ skillScripts: _scripts, ...access }: AgentAccess): AgentAccess => access;

export class ClaudeAgent implements IAgent {
  readonly capabilities = CLAUDE_CAPABILITIES;
  readonly wording: IAgentWording = claudeWording;
  readonly #ask: (options: AskOptions) => Promise<AgentReply>;
  readonly #converse: (options: ConversationOptions) => AgentSession;
  readonly #call: () => ClaudeCallSettings;
  readonly #skillScripts: () => boolean;

  constructor({
    ask = askClaude,
    converse = startConversation,
    call = claudeCall,
    skillScripts = () => false,
  }: ClaudeAgentDeps = {}) {
    this.#ask = ask;
    this.#converse = converse;
    this.#call = call;
    this.#skillScripts = skillScripts;
  }

  // Why: without a ready Python the job runs without the scripts, and Claude is not told about a tool that fails.
  #access(access: AgentAccess): AgentAccess {
    return access.skillScripts && !this.#skillScripts() ? withoutScripts(access) : access;
  }

  // Why the settings are read per call: a change in the parents' settings counts for the next job.
  // Why a job's own effort wins: the avatar needs low for its time limit, a lesson needs high for depth.
  ask(task: AgentTask): Promise<AgentReply> {
    const { model, effort } = this.#call();
    return this.#ask({
      ...task,
      ...(task.access ? { access: this.#access(task.access) } : {}),
      model,
      effort: claudeEffort(task.effort) ?? effort,
    });
  }

  converse(job: AgentConversationJob): AgentSession {
    return this.#converse({
      kind: job.kind,
      kidId: job.kidId,
      instructions: job.instructions,
      folder: kidFolder(job.kidId),
      access: this.#access({ readFiles: true, skills: true, skillScripts: true, appTools: job.appTools }),
      ...this.#call(),
      onEvent: job.onEvent,
    });
  }
}
