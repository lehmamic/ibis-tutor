// toolMaker.ts – A small helper to add MCP tools, the same as in Magpie.
// An error inside a tool becomes a tool error that Claude can read and fix, never a crash.
// A ToolSession says whose tools they are: the kid and the secret token of the running conversation.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z } from 'zod';

export type ToolSession = { kind: 'talk' | 'practice'; kidId: string; token: string };

export function toolMaker(server: McpServer) {
  return <S extends z.ZodRawShape>(
    name: string,
    description: string,
    shape: S,
    run: (a: z.infer<z.ZodObject<S>>) => Promise<unknown> | unknown,
  ) => {
    server.registerTool(name, { description, inputSchema: shape }, (async (args: z.infer<z.ZodObject<S>>) => {
      try {
        const out = await run(args);
        return { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out) }] };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: (e as Error).message }] };
      }
    }) as never);
  };
}
