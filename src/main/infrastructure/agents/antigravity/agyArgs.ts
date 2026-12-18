import type { AgentAccess, AppToolAccess } from '../../../application/abstractions/IAgent.ts';
import type { AgentEffort } from '../../../domain/agents/types.ts';
import { grantedAppTools, grantsScripts } from '../shared/appTools.ts';
import { withScriptsNote } from '../shared/scriptsNote.ts';

export const AGENT_NAME = 'ibis-tutor';
export const PLUGIN = 'ibis';
const APP_SERVER = 'ibis';
export const READ_FILE = 'read_file';
export const CALL_APP_TOOL = 'call_mcp_tool';
const FINISH = 'finish';

export type AgyEffort = 'low' | 'medium' | 'high';

const AGY_EFFORTS: Record<AgentEffort, AgyEffort> = { low: 'low', normal: 'medium', high: 'high' };
const MODEL_WITH_EFFORT = /-(?:low|medium|high|xhigh)$/;

export const agyEffort = (effort: AgentEffort | undefined): AgyEffort | undefined =>
  effort ? AGY_EFFORTS[effort] : undefined;

// Why finish only with a schema: without this tool agy never returns structured output and answers in prose.
export const agyTools = (access: AgentAccess, withSchema: boolean): string[] => [
  ...(access.readFiles || access.skills ? [READ_FILE] : []),
  ...(withSchema ? [FINISH] : []),
];

// Why: agy's read_file refuses a relative path, and the orders name files relative to the child's folder.
const folderNote = (folder: string): string =>
  `The current folder is "${folder}". A file path in an order is relative to it. ${READ_FILE} takes only absolute paths, so put the current folder in front.`;

export const withNotes = (instructions: string, access: AgentAccess, folder: string): string =>
  withScriptsNote(
    [instructions, ...(access.readFiles ? [folderNote(folder)] : [])].join('\n\n'),
    folder,
    grantsScripts(access),
  );

export function agentFile(instructions: string, tools: string[], access: AgentAccess, folder: string): string {
  return [
    '---',
    `name: ${AGENT_NAME}`,
    'description: Ibis',
    'mainAgent: true',
    'subagent: false',
    `tools: [${tools.join(', ')}]`,
    '---',
    withNotes(instructions, access, folder),
    '',
  ].join('\n');
}

export const appServerConfig = ({ url, token }: AppToolAccess): object => ({
  mcpServers: { [APP_SERVER]: { url, headers: { Authorization: 'Bearer ' + token } } },
});

const allowedAppTools = (access: AgentAccess): string[] => {
  if (!access.appTools) return [];
  const names = grantedAppTools(access.appTools, grantsScripts(access));
  return (names === 'all' ? ['*'] : names).map((name) => `mcp(${PLUGIN}_${APP_SERVER}/${name})`);
};

export const agySettings = (access: AgentAccess, unreadable: string[]): object => ({
  permissions: { allow: allowedAppTools(access), deny: unreadable.map((p) => `${READ_FILE}(${p})`) },
});

export type AgyArgs = {
  store?: string;
  workspace: string;
  settings: string;
  model?: string;
  effort?: AgyEffort;
  schema?: object;
  prompt?: string;
};

// Why --no-server: without it agy may attach to a shared server of the user, which runs outside the sandbox.
// Why --disable-slash-commands: a text of the child that starts with a slash must reach the model, not run a command.
export const agyArgs = ({ store, workspace, settings, model, effort, schema, prompt }: AgyArgs): string[] => [
  '--no-server',
  '--disable-slash-commands',
  ...(store ? ['--add-dir', store] : []),
  '--add-dir',
  workspace,
  '--agent',
  AGENT_NAME,
  '--settings',
  settings,
  '--output-format',
  'stream-json',
  ...(model ? ['--model', model] : []),
  ...(effort && !(model && MODEL_WITH_EFFORT.test(model)) ? ['--effort', effort] : []),
  ...(schema ? ['--json-schema', JSON.stringify(schema)] : []),
  ...(prompt === undefined ? ['--input-format', 'stream-json', '-p='] : [`-p=${prompt}`]),
];
