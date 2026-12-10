export type ClaudeTool =
  | { state: 'checking' }
  | { state: 'missing'; problem?: string }
  | { state: 'loggedOut'; version?: string }
  | { state: 'ready'; version?: string; account?: string; loginUnknown?: boolean };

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

export type ClaudeAnswer = { ok: true; text: string } | { ok: false; error: string };

export type AvatarAnswer = { ok: true; svg: string } | { ok: false; error: string };
