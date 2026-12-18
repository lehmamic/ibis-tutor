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
import { ANTIGRAVITY_DEFAULT_MODEL } from '../../../domain/agents/antigravityModels.ts';
import { AGENT_EFFORTS } from '../../../domain/agents/types.ts';
import { kidFolder } from '../../persistence/storage.ts';
import { withoutScripts } from '../shared/appTools.ts';
import { agyEffort } from './agyArgs.ts';
import { askAgy } from './agyAsk.ts';
import type { AgyCallSettings } from './agyCall.ts';
import { converseWithAgy } from './agyConversation.ts';
import { type AgyRuntime, agyRuntime } from './agyRun.ts';
import { antigravityWording } from './antigravityWording.ts';

export const ANTIGRAVITY_CAPABILITIES: AgentCapabilities = {
  oneShotJson: true,
  multiTurn: true,
  appTools: 'http',
  skills: true,
  web: false,
  effortLevels: AGENT_EFFORTS,
  limitEvents: false,
};

export type AntigravityAgentDeps = {
  call?: () => AgyCallSettings;
  skillScripts?: () => boolean;
  runtime?: Partial<AgyRuntime>;
};

export class AntigravityAgent implements IAgent {
  readonly capabilities = ANTIGRAVITY_CAPABILITIES;
  readonly wording: IAgentWording = antigravityWording;
  readonly #call: () => AgyCallSettings;
  readonly #skillScripts: () => boolean;
  readonly #runtime: AgyRuntime;

  constructor({
    call = () => ({ model: ANTIGRAVITY_DEFAULT_MODEL }),
    skillScripts = () => false,
    runtime,
  }: AntigravityAgentDeps = {}) {
    this.#call = call;
    this.#skillScripts = skillScripts;
    this.#runtime = agyRuntime(runtime);
  }

  #access(access: AgentAccess): AgentAccess {
    return this.#skillScripts() ? access : withoutScripts(access);
  }

  ask(task: AgentTask): Promise<AgentReply> {
    const { model, effort } = this.#call();
    return askAgy(
      { ...task, access: this.#access(task.access ?? {}), model, effort: agyEffort(task.effort) ?? effort },
      this.#runtime,
    );
  }

  converse({ kind, kidId, instructions, appTools, onEvent }: AgentConversationJob): AgentSession {
    const access = this.#access({ readFiles: true, skills: true, skillScripts: true, appTools });
    return converseWithAgy(
      { kind, kidId, instructions, folder: kidFolder(kidId), access, ...this.#call(), onEvent },
      this.#runtime,
    );
  }
}
