// ibisTools.ts – The tools of one MCP request: a talk's or a practice's, each sending its requests as Ibis.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { registerPracticeTools } from './practiceTools.ts';
import { registerTalkTools } from './talkTools.ts';
import type { ToolSession } from './toolMaker.ts';

export function ibisTools(ibis: Mediator): (mcp: McpServer, session: ToolSession) => void {
  return (mcp, session) =>
    session.kind === 'talk' ? registerTalkTools(mcp, session, ibis) : registerPracticeTools(mcp, session, ibis);
}
