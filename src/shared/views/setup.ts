export type AgentId = 'claude' | 'antigravity' | 'codex';

export type AgentToolState = 'checking' | 'missing' | 'tooOld' | 'loggedOut' | 'ready';

export type AgentTool = {
  id: string;
  label: string;
  program: string;
  runnable: boolean;
  state: AgentToolState;
  version?: string;
  minVersion: string;
  account?: string;
  loginUnknown?: boolean;
  path?: string;
  problem?: string;
  installCommand: string;
  updateCommand: string;
  updateInApp: boolean;
  hasUsage: boolean;
  limit?: AgentLimit;
};

export type PythonTool =
  | { state: 'checking' }
  // Why: the scripts run only in the macOS sandbox (ADR-029).
  | { state: 'unsupported' }
  | { state: 'missing'; xcode: boolean }
  | { state: 'noPackages'; version: string; update?: boolean }
  | { state: 'ready'; version: string };

export type AgentJobKind = 'install' | 'update' | 'login';

export type ToolsJobError =
  | 'installFailed'
  | 'notFoundAfterInstall'
  | 'updateFailed'
  | 'stillTooOld'
  | 'programGone'
  | 'loginNotArrived'
  | 'loginFailed'
  | 'pythonNotStarting'
  | 'tooSlow'
  | 'cancelled';

export type ToolsJob = {
  kind: AgentJobKind | 'python';
  agentId?: string;
  running: boolean;
  ok?: boolean;
  error?: ToolsJobError;
  output: string;
  url?: string;
  codeWanted?: boolean;
};

export type ToolsView = {
  agents: AgentTool[];
  active: string;
  proposed: string;
  usedUpUntil?: string;
  python: PythonTool;
  job: ToolsJob | null;
  terminal: boolean;
};

export type AgentFailure = 'notFound' | 'notLoggedIn' | 'timeout' | 'cancelled' | 'exhausted' | 'badAnswer' | 'failed';

export type AvatarAnswer = { ok: true; svg: string } | { ok: false; reason: AgentFailure };

export const AVATAR_EXPECTED_SECONDS = 40;
export const AVATAR_TIME_LIMIT_SECONDS = 90;

export type AgentLimit = { level: 'warning' | 'exhausted'; resetsAt?: string };

export type AgentTestResult =
  | { ok: true; durationMs: number; limit?: AgentLimit }
  | { ok: false; reason: AgentFailure; durationMs: number; limit?: AgentLimit };

export type QuotaBucket = { name: string; remaining: number; resetsAt?: string };

export type AgentUsage = { known: boolean; buckets: QuotaBucket[] };
