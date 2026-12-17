import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { runSkillScriptArgs, RunSkillScriptQuery } from '../../application/skills/queries/RunSkillScript.ts';
import { toolMaker, type ToolSession } from './toolMaker.ts';

export function registerSkillTools(server: McpServer, session: ToolSession, ibis: Mediator): void {
  const tool = toolMaker(server);
  const own = { kidId: session.kidId, token: session.token };

  tool(
    'run_skill_script',
    'Run a Python script of a skill in a sandbox and get its exit code, stdout, stderr, the files it wrote and the pictures among them. Only files in the scripts/ folder of the skill. No internet. Input files are paths relative to the working folder; save files only in the scratch folder named in your instructions.',
    runSkillScriptArgs,
    (args) => ibis.send(RunSkillScriptQuery, { ...own, ...args }),
  );
}
