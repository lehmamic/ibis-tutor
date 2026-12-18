import type { AgentEffort } from '../../domain/agents/types.ts';
import type { JobActivity } from '../../domain/material/jobProgress.ts';
import type { IAgentWording } from './IAgentWording.ts';

export const AGENT_TIME_LIMIT_MS = 120_000;

export type AgentCallKind =
  | 'avatar'
  | 'material'
  | 'exercises'
  | 'worksheetCheck'
  | 'sheetDiagnosis'
  | 'sourceSearch'
  | 'representation'
  | 'lesson'
  | 'reference'
  | 'test';

export type ConversationKind = 'talk' | 'practice';

export type AgentCapabilities = {
  oneShotJson: boolean;
  multiTurn: boolean;
  appTools: 'http' | 'in-process';
  skills: boolean;
  web: boolean;
  effortLevels: readonly AgentEffort[];
  limitEvents: boolean;
};

export type AppToolName = 'find_representations' | 'draw_representation' | 'run_skill_script';

export type AppToolAccess = { url: string; token: string; callId: string; tools?: readonly AppToolName[] };

export type AgentAccess = {
  readFiles?: boolean;
  skills?: boolean;
  skillScripts?: boolean;
  web?: boolean;
  appTools?: AppToolAccess;
};

export type AgentActivity = Exclude<JobActivity, { type: 'files' }>;

export type AgentErrorKind = 'timeout' | 'cancelled' | 'failed' | 'exhausted';

export type AgentSetupProblem = 'notFound' | 'notLoggedIn';

export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'activity'; activity: AgentActivity }
  | { type: 'usage'; model?: string; inputTokens?: number; outputTokens?: number }
  | { type: 'limit'; level: 'warning' | 'exhausted'; resetsAt?: string }
  | {
      type: 'error';
      kind: AgentErrorKind;
      message: string;
      setup?: AgentSetupProblem;
      resetsAt?: string;
      ended: boolean;
    }
  | { type: 'done'; ended: boolean };

export type AgentTask = {
  kind: AgentCallKind;
  jobId?: string;
  instructions: string;
  prompt: string;
  folder: string;
  access?: AgentAccess;
  effort?: AgentEffort;
  timeLimitMs?: number;
  signal?: AbortSignal;
  schema?: object;
  onEvent?: (event: AgentEvent) => void;
};

export type AgentReply =
  | { ok: true; text: string }
  | { ok: false; kind: AgentErrorKind; error: string; setup?: AgentSetupProblem; resetsAt?: string };

export type AgentConversationJob = {
  kind: ConversationKind;
  kidId: string;
  instructions: string;
  appTools: AppToolAccess;
  // Why from the caller: the words of Ibis go through the tools, so no agent and no roster has the history.
  recap: () => string;
  onEvent: (event: AgentEvent) => void;
};

export type AgentSession = { send(text: string): void; cancel(): void; close(): void };

export interface IAgent {
  readonly capabilities: AgentCapabilities;
  readonly wording: IAgentWording;
  ask(task: AgentTask): Promise<AgentReply>;
  converse(job: AgentConversationJob): AgentSession;
}
