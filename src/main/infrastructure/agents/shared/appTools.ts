import type { AgentAccess, AppToolAccess, AppToolName } from '../../../application/abstractions/IAgent.ts';

export const RUN_SKILL_SCRIPT: AppToolName = 'run_skill_script';

// Why appTools: the scripts run through an app tool, so a call without the app's MCP server has no scripts.
export const grantsScripts = (access: AgentAccess = {}): boolean =>
  !!access.skills && !!access.skillScripts && !!access.appTools;

export function grantedAppTools(appTools: AppToolAccess, scripts: boolean): readonly AppToolName[] | 'all' {
  if (!appTools.tools) return 'all';
  return scripts && !appTools.tools.includes(RUN_SKILL_SCRIPT) ? [...appTools.tools, RUN_SKILL_SCRIPT] : appTools.tools;
}

export const withoutScripts = ({ skillScripts: _scripts, ...access }: AgentAccess): AgentAccess => access;
