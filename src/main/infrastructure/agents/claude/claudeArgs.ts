import type { AgentAccess, AppToolAccess, AppToolName } from '../../../application/abstractions/IAgent.ts';
import { scratchFolder } from '../../skills/scratch.ts';
import { skillStoreDir } from '../skillStore.ts';

export const WEB_TOOLS = ['WebSearch', 'WebFetch'];
const FILE_TOOLS = ['Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Glob', 'Grep', 'LS', 'Bash'];
const APP_SERVER = 'ibis';
const APP_TOOL_PREFIX = `mcp__${APP_SERVER}`;
const RUN_SKILL_SCRIPT: AppToolName = 'run_skill_script';
const SHELL = 'Bash';

export const WEB_WITH_FILES = 'A call with web tools must not reach files or a shell.';
export const FILE_TOOLS_ALLOWED =
  'File tools are never pre-allowed; a call reads only its folder and its --add-dir folders.';
export const NO_SHELL = 'No call gets a shell; skill scripts run through the app tool run_skill_script (ADR-029).';

const toolName = (rule: string) => rule.replace(/\(.*$/, '');
const isFileTool = (rule: string) => FILE_TOOLS.includes(toolName(rule));

// Why: headless Claude Code reads any path with a pre-allowed Read; a Read only in --tools is limited to the working
// folder and the --add-dir folders, so a prepared material file cannot make a job read other folders.
function guardFiles(allowed: string[]): void {
  if (allowed.some(isFileTool)) throw new Error(FILE_TOOLS_ALLOWED);
}

// Why a throw and not a quiet fix: a page can tell the agent anything, so a call that reads the web must never be
// able to read the kid's files or run a script, also not after a later change.
function guardWeb(tools: string[], allowed: string[]): boolean {
  const web = tools.some((t) => WEB_TOOLS.includes(t));
  if (web && [...tools, ...allowed].some((t) => isFileTool(t) || t.startsWith('mcp__')))
    throw new Error(WEB_WITH_FILES);
  return web;
}

// Why a throw: a shell would reach every file of the computer; the scripts run in the app's own sandbox instead.
function guardShell(tools: string[]): void {
  if (tools.includes(SHELL)) throw new Error(NO_SHELL);
}

function guardAccess(access: AgentAccess): void {
  if (access.web && (access.readFiles || access.skillScripts || access.appTools)) throw new Error(WEB_WITH_FILES);
}

export type ClaudeTools = { tools: string[]; allowed: string[]; scripts: boolean };

const appToolRules = (appTools: AppToolAccess | undefined, scripts: boolean): string[] => {
  if (!appTools) return [];
  if (!appTools.tools) return [APP_TOOL_PREFIX];
  const names =
    scripts && !appTools.tools.includes(RUN_SKILL_SCRIPT) ? [...appTools.tools, RUN_SKILL_SCRIPT] : appTools.tools;
  return names.map((name) => `${APP_TOOL_PREFIX}__${name}`);
};

// Why appTools: the scripts run through an app tool, so a call without the app's MCP server has no scripts.
export const scriptsGranted = (access: AgentAccess = {}): boolean =>
  !!access.skills && !!access.skillScripts && !!access.appTools;

// Why only the tools that are not file tools are pre-allowed: see guardFiles.
export function claudeTools(access: AgentAccess = {}): ClaudeTools {
  guardAccess(access);
  const tools = [
    ...(access.web ? WEB_TOOLS : []),
    ...(access.readFiles ? ['Read'] : []),
    ...(access.skills ? ['Skill'] : []),
  ];
  const scripts = scriptsGranted(access);
  return {
    tools,
    allowed: [...tools.filter((t) => !isFileTool(t)), ...appToolRules(access.appTools, scripts)],
    scripts,
  };
}

export const appToolsArgs = (appTools: AppToolAccess | undefined): string[] =>
  appTools
    ? [
        '--mcp-config',
        JSON.stringify({
          mcpServers: {
            [APP_SERVER]: { type: 'http', url: appTools.url, headers: { Authorization: 'Bearer ' + appTools.token } },
          },
        }),
      ]
    : [];

export function scriptsNote(folder: string): string {
  return [
    `Run the Python scripts of a skill only with the Ibis tool ${RUN_SKILL_SCRIPT}: skill is the folder name of the skill (for example solve-math-rigorously), script is the file name in its scripts/ folder (for example math_verify.py), args is the list of arguments, one string per argument, without shell quotes.`,
    'A command in a skill like `.venv/bin/python3 scripts/<script>.py <arguments>` means this tool. There is no shell and no internet.',
    'Input files are paths relative to the current folder.',
    `Save files (for example pictures) only in "${scratchFolder(folder)}". The tool returns the pictures a script saved there.`,
  ].join('\n');
}

export const withScriptsNote = (instructions: string, folder: string, scripts: boolean): string =>
  scripts ? `${instructions}\n\n${scriptsNote(folder)}` : instructions;

export function commonArgs(
  tools: string[],
  allowed: string[],
  folder: string,
  instructions: string,
  scripts = false,
): string[] {
  const store = skillStoreDir();
  const web = guardWeb(tools, allowed);
  guardFiles(allowed);
  guardShell(tools);
  return [
    '--system-prompt',
    withScriptsNote(instructions, folder, scripts && !web),
    '--tools',
    tools.join(','),
    ...(allowed.length ? ['--allowedTools', allowed.join(',')] : []),
    '--no-session-persistence',
    '--strict-mcp-config',
    // Why: a kid's session must not see the parents' own skills, plugins, hooks, MCP servers or CLAUDE.md.
    '--setting-sources',
    'project',
    '--settings',
    JSON.stringify({ disableAllHooks: true }),
    ...(store ? ['--add-dir', store] : []),
  ];
}

export const accessArgs = (access: AgentAccess | undefined, folder: string, instructions: string): string[] => {
  const { tools, allowed, scripts } = claudeTools(access);
  return [...commonArgs(tools, allowed, folder, instructions, scripts), ...appToolsArgs(access?.appTools)];
};
