// Why one file: everything here was read in the source of Codex (tag rust-v0.179.0) and can change with a version (ADR-037).
export const MIN_CODEX_VERSION = '0.179.0';

export const AUTH_FILE = 'auth.json';
export const TOKEN_VARIABLE = 'IBIS_APP_TOKEN';
export const APP_SERVER = 'ibis';
export const READ_FILE = 'read_file';

export const REQUEST = {
  initialize: 'initialize',
  threadStart: 'thread/start',
  turnStart: 'turn/start',
  account: 'account/read',
  rateLimits: 'account/rateLimits/read',
  models: 'model/list',
} as const;

export const INITIALIZED = 'initialized';
export const TOOL_CALL = 'item/tool/call';

export const NOTIFICATION = {
  itemStarted: 'item/started',
  itemCompleted: 'item/completed',
  answerDelta: 'item/agentMessage/delta',
  tokenUsage: 'thread/tokenUsage/updated',
  rateLimits: 'account/rateLimits/updated',
  error: 'error',
  turnCompleted: 'turn/completed',
} as const;

export const ITEM = { answer: 'agentMessage', appTool: 'mcpToolCall', dynamicTool: 'dynamicToolCall' } as const;

// Why a list of what is allowed: a tool that a Codex update adds must end the call, not slip through.
export const HARMLESS_ITEMS: readonly string[] = [
  ITEM.answer,
  'userMessage',
  'reasoning',
  'plan',
  'contextCompaction',
  'sleep',
];

export const USED_UP_ERRORS: readonly string[] = [
  'usageLimitExceeded',
  'apiKeySpendLimitExceeded',
  'projectSpendLimitExceeded',
  'organizationSpendLimitExceeded',
  'gatewaySpendLimitExceeded',
];
export const LOGIN_ERROR = 'unauthorized';
export const UNAUTHORIZED_STATUS = 401;

const OFF_FEATURES = [
  'shell_tool',
  'unified_exec',
  'view_image',
  'image_generation',
  'multi_agent',
  'apps',
  'plugins',
  'remote_plugin',
  'hooks',
  'memories',
  'goals',
  'tool_suggest',
  'browser_use',
  'computer_use',
  'js_repl',
  'code_mode',
];

export type ConfigValue = string | number | boolean | readonly string[];
export type CodexConfig = Record<string, ConfigValue>;

export const processConfig = (episodeState: string): CodexConfig => ({
  ...Object.fromEntries(OFF_FEATURES.map((name) => [`features.${name}`, false])),
  web_search: 'disabled',
  project_doc_max_bytes: 0,
  'skills.bundled.enabled': false,
  'skills.include_instructions': false,
  'history.persistence': 'none',
  'analytics.enabled': false,
  check_for_update_on_startup: false,
  cli_auth_credentials_store: 'file',
  sqlite_home: episodeState,
  log_dir: episodeState,
});

export const appServerConfig = (url: string, tools: readonly string[] | 'all'): CodexConfig => {
  const server = `mcp_servers.${APP_SERVER}`;
  return {
    [`${server}.url`]: url,
    [`${server}.bearer_token_env_var`]: TOKEN_VARIABLE,
    [`${server}.required`]: true,
    [`${server}.default_tools_approval_mode`]: 'approve',
    ...(tools === 'all' ? {} : { [`${server}.enabled_tools`]: tools }),
  };
};

// Why JSON: strings, numbers, booleans and lists of strings are written the same way in TOML.
export const configArgs = (config: CodexConfig): string[] =>
  Object.entries(config).flatMap(([name, value]) => ['-c', `${name}=${JSON.stringify(value)}`]);

export const serverArgs = (episodeState: string): string[] => [
  'app-server',
  ...configArgs(processConfig(episodeState)),
];

// Why «none»: without an execution environment Codex has no place where a command could run.
export const NO_EXECUTION = { CODEX_EXEC_SERVER_URL: 'none' };
