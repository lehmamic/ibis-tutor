import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { registerJobTools } from './jobTools.ts';
import { registerPracticeTools } from './practiceTools.ts';
import { registerTalkTools } from './talkTools.ts';
import type { ToolSession } from './toolMaker.ts';

export function ibisTools(ibis: Mediator): (mcp: McpServer, session: ToolSession) => void {
  return (mcp, session) => {
    if (session.kind === 'talk') registerTalkTools(mcp, session, ibis);
    else if (session.kind === 'practice') registerPracticeTools(mcp, session, ibis);
    else registerJobTools(mcp, session, ibis);
  };
}
