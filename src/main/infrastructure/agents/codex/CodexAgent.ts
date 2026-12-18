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
import { agentWording } from '../shared/agentWording.ts';
import { withoutScripts } from '../shared/appTools.ts';
import { askCodex } from './codexAsk.ts';
import { type CodexCallSettings, codexEffort } from './codexCall.ts';
import { codexCallSettings } from './codexCallSettings.ts';
import { converseWithCodex } from './codexConversation.ts';
import { type CodexRuntime, codexRuntime } from './codexRun.ts';

export const CODEX_CAPABILITIES: AgentCapabilities = {
  oneShotJson: true,
  multiTurn: true,
  appTools: 'http',
  skills: true,
  web: false,
  effortLevels: AGENT_EFFORTS,
  limitEvents: true,
};

export type CodexAgentDeps = {
  call?: () => CodexCallSettings;
  skillScripts?: () => boolean;
  runtime?: Partial<CodexRuntime>;
};

export class CodexAgent implements IAgent {
  readonly capabilities = CODEX_CAPABILITIES;
  readonly wording: IAgentWording = agentWording;
  readonly #call: () => CodexCallSettings;
  readonly #skillScripts: () => boolean;
  readonly #runtime: CodexRuntime;

  constructor({ call = codexCallSettings, skillScripts = () => false, runtime }: CodexAgentDeps = {}) {
    this.#call = call;
    this.#skillScripts = skillScripts;
    this.#runtime = codexRuntime(runtime);
  }

  #access(access: AgentAccess): AgentAccess {
    return this.#skillScripts() ? access : withoutScripts(access);
  }

  ask(task: AgentTask): Promise<AgentReply> {
    const { model, effort } = this.#call();
    return askCodex(
      { ...task, access: this.#access(task.access ?? {}), model, effort: codexEffort(task.effort) ?? effort },
      this.#runtime,
    );
  }

  converse({ kind, kidId, instructions, appTools, onEvent }: AgentConversationJob): AgentSession {
    const access = this.#access({ readFiles: true, skills: true, skillScripts: true, appTools });
    return converseWithCodex(
      { kind, kidId, instructions, folder: kidFolder(kidId), access, ...this.#call(), onEvent },
      this.#runtime,
    );
  }
}
