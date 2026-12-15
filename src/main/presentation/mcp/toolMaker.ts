import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z } from 'zod';

export type ToolSession = { kind: 'talk' | 'practice' | 'job'; kidId: string; token: string };

type Pictures = { text: string; images: { data: string; mimeType: string }[] };

const isPictures = (out: unknown): out is Pictures =>
  !!out &&
  typeof out === 'object' &&
  Array.isArray((out as Pictures).images) &&
  typeof (out as Pictures).text === 'string';

const contentOf = (out: unknown) =>
  isPictures(out)
    ? [
        { type: 'text', text: out.text },
        ...out.images.map((i) => ({ type: 'image', data: i.data, mimeType: i.mimeType })),
      ]
    : [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out) }];

export function toolMaker(server: McpServer) {
  return <S extends z.ZodRawShape>(
    name: string,
    description: string,
    shape: S,
    run: (a: z.infer<z.ZodObject<S>>) => Promise<unknown> | unknown,
  ) => {
    server.registerTool(name, { description, inputSchema: shape }, (async (args: z.infer<z.ZodObject<S>>) => {
      // Why: an error becomes a tool error that Claude can read and fix, never a crash.
      try {
        return { content: contentOf(await run(args)) };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: (e as Error).message }] };
      }
    }) as never);
  };
}
