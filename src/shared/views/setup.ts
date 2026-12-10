export type ClaudeTool =
  | { state: 'checking' }
  | { state: 'missing'; problem?: string }
  | { state: 'loggedOut'; version?: string; path?: string }
  | { state: 'ready'; version?: string; account?: string; loginUnknown?: boolean; path?: string };

export type PythonTool =
  | { state: 'checking' }
  // Why: on Windows the sandbox for the scripts does not work.
  | { state: 'unsupported' }
  | { state: 'missing'; xcode: boolean }
  | { state: 'noPackages'; version: string; update?: boolean }
  | { state: 'ready'; version: string; claudeTooOld?: boolean };

export type ToolsJob = {
  kind: 'install' | 'login' | 'python';
  running: boolean;
  ok?: boolean;
  error?: string;
  output: string;
  url?: string;
  codeWanted?: boolean;
};

export type ToolsView = {
  claude: ClaudeTool;
  python: PythonTool;
  job: ToolsJob | null;
  installCommand: string;
  terminal: boolean;
};

export const CLAUDE_FAILURES = ['notFound', 'notLoggedIn', 'timeout', 'cancelled', 'badAnswer', 'failed'] as const;
export type ClaudeFailure = (typeof CLAUDE_FAILURES)[number];

export type ClaudeAnswer = { ok: true; text: string } | { ok: false; error: string; reason: ClaudeFailure };

export type AvatarAnswer = { ok: true; svg: string } | { ok: false; reason: ClaudeFailure };

export const AVATAR_EXPECTED_SECONDS = 40;
export const AVATAR_TIME_LIMIT_SECONDS = 90;

export type ClaudeTestResult =
  { ok: true; durationMs: number } | { ok: false; reason: ClaudeFailure; durationMs: number };
