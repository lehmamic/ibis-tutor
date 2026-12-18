import type {
  AgentCapabilities,
  AgentConversationJob,
  AgentEvent,
  AgentReply,
  AgentSession,
  AgentTask,
  IAgent,
} from '../../src/main/application/abstractions/IAgent.ts';
import type { IAgentWording } from '../../src/main/application/abstractions/IAgentWording.ts';
import { AGENT_EFFORTS } from '../../src/main/domain/agents/types.ts';
import { agentWording } from '../../src/main/infrastructure/agents/shared/agentWording.ts';

export type FakeConversation = AgentConversationJob & {
  onTurnEnd(ok: boolean, error?: string): void;
  onExit(error?: string): void;
};

export type FakeSession = { job: FakeConversation; sent: string[]; stopped: boolean; cancelled: boolean };

export type FakeReply = (task: AgentTask) => AgentReply | Promise<AgentReply>;

export const FAKE_CAPABILITIES: AgentCapabilities = {
  oneShotJson: true,
  multiTurn: true,
  appTools: 'http',
  skills: true,
  web: true,
  effortLevels: AGENT_EFFORTS,
  limitEvents: true,
};

export const replyWith =
  (text: string): FakeReply =>
  () => ({ ok: true, text });

export const replyJson =
  (answer: (task: AgentTask) => unknown): FakeReply =>
  (task) => ({
    ok: true,
    text: JSON.stringify(answer(task)),
  });

const NO_REPLY: FakeReply = () => ({ ok: false, kind: 'failed', error: 'no reply scripted' });

// Why the Claude wording: the orders of the use cases then read as in the app, so tests can look for skill names.
export class FakeAgent implements IAgent {
  readonly capabilities: AgentCapabilities;
  readonly wording: IAgentWording = agentWording;
  readonly asked: AgentTask[] = [];
  readonly sessions: FakeSession[] = [];
  reply: FakeReply;

  constructor(reply: FakeReply = NO_REPLY, capabilities = FAKE_CAPABILITIES) {
    this.reply = reply;
    this.capabilities = capabilities;
  }

  async ask(task: AgentTask): Promise<AgentReply> {
    this.asked.push(task);
    return this.reply(task);
  }

  converse(job: AgentConversationJob): AgentSession {
    const emit = (event: AgentEvent) => job.onEvent(event);
    const session: FakeSession = {
      job: {
        ...job,
        onTurnEnd: (ok, error) =>
          emit(
            ok ? { type: 'done', ended: false } : { type: 'error', kind: 'failed', message: error ?? '', ended: false },
          ),
        onExit: (error) =>
          emit(
            error === undefined
              ? { type: 'done', ended: true }
              : { type: 'error', kind: 'failed', message: error, ended: true },
          ),
      },
      sent: [],
      stopped: false,
      cancelled: false,
    };
    this.sessions.push(session);
    return {
      send: (text) => void session.sent.push(text),
      cancel: () => {
        session.stopped = true;
        session.cancelled = true;
      },
      close: () => {
        session.stopped = true;
      },
    };
  }
}
