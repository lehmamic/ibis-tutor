import { mkdirSync } from 'node:fs';

import type { AgentAccess, AppToolAccess } from '../../../application/abstractions/IAgent.ts';
import type { MathPython } from '../../setup/tools.ts';
import { mathShell } from './mathShell.ts';
import { pluginDir, scriptSkills } from './plugin.ts';

let mathPython: MathPython | null = null;
export function setMathPython(python: MathPython | null): void {
  mathPython = python;
}

export const WEB_TOOLS = ['WebSearch', 'WebFetch'];
const FILE_TOOLS = ['Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Glob', 'Grep', 'LS', 'Bash'];
const APP_SERVER = 'ibis';
const APP_TOOL_PREFIX = `mcp__${APP_SERVER}`;

export const WEB_WITH_FILES = 'A call with web tools must not reach files or a shell.';
export const FILE_TOOLS_ALLOWED =
  'File tools are never pre-allowed; a call reads only its folder and its --add-dir folders.';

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

function guardAccess(access: AgentAccess): void {
  if (access.web && (access.readFiles || access.skillScripts || access.appTools)) throw new Error(WEB_WITH_FILES);
}

export type ClaudeTools = { tools: string[]; allowed: string[]; scripts: boolean };

const appToolRules = (appTools: AppToolAccess | undefined): string[] => {
  if (!appTools) return [];
  return appTools.tools ? appTools.tools.map((name) => `${APP_TOOL_PREFIX}__${name}`) : [APP_TOOL_PREFIX];
};

// Why only the tools that are not file tools are pre-allowed: see guardFiles.
export function claudeTools(access: AgentAccess = {}): ClaudeTools {
  guardAccess(access);
  const tools = [
    ...(access.web ? WEB_TOOLS : []),
    ...(access.readFiles ? ['Read'] : []),
    ...(access.skills ? ['Skill'] : []),
  ];
  return {
    tools,
    allowed: [...tools.filter((t) => !isFileTool(t)), ...appToolRules(access.appTools)],
    scripts: !!access.skills && !!access.skillScripts,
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

export function commonArgs(
  tools: string[],
  allowed: string[],
  folder: string,
  instructions: string,
  python: MathPython | null = mathPython,
  scripts = true,
): string[] {
  const plugin = pluginDir();
  const web = guardWeb(tools, allowed);
  guardFiles(allowed);
  let shell = scripts && tools.includes('Skill') && !web ? mathShell(python, scriptSkills(), plugin, folder) : null;
  // Why: without a scratch folder (disk full …) the job runs without the scripts instead of failing.
  if (shell)
    try {
      mkdirSync(shell.scratch, { recursive: true });
    } catch {
      shell = null;
    }
  const allTools = [...tools, ...(shell?.tools ?? [])];
  const allAllowed = [...allowed, ...(shell?.allowed ?? [])];
  return [
    '--system-prompt',
    shell ? `${instructions}\n\n${shell.note}` : instructions,
    '--tools',
    allTools.join(','),
    ...(allAllowed.length ? ['--allowedTools', allAllowed.join(',')] : []),
    '--no-session-persistence',
    '--strict-mcp-config',
    // Why: a kid's session must not see the parents' own skills, plugins, hooks, MCP servers or CLAUDE.md.
    '--setting-sources',
    'project',
    '--settings',
    JSON.stringify({ disableAllHooks: true, ...(shell ? { sandbox: shell.sandbox, env: shell.env } : {}) }),
    ...(plugin ? ['--plugin-dir', plugin, '--add-dir', plugin] : []),
    ...(shell ? ['--add-dir', shell.scratch] : []),
  ];
}

export const accessArgs = (access: AgentAccess | undefined, folder: string, instructions: string): string[] => {
  const { tools, allowed, scripts } = claudeTools(access);
  return [...commonArgs(tools, allowed, folder, instructions, mathPython, scripts), ...appToolsArgs(access?.appTools)];
};
