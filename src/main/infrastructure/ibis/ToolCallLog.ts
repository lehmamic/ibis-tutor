import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';

import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { inToolTrace, newToolTrace, type ToolTrace } from '../system/toolTrace.ts';

export type ToolCaller = { id: string; kind: 'talk' | 'practice' | 'job'; kidId: string };

type Call = { tool: string; started: number; bytesIn: number };
type Block = { type?: unknown; text?: unknown; mimeType?: unknown };

const TOOL_NAME = /^[a-z_]{1,64}$/;
const INVALID_NAME = 'invalid';

const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const bytesOf = (value: unknown): number => Buffer.byteLength(JSON.stringify(value) ?? '');

// Why no picture data: a picture as base64 would fill the entry and says nothing to a reader.
const blockText = ({ type, text, mimeType }: Block): string =>
  type === 'text' ? String(text) : `[${String(mimeType ?? type)}]`;

function outputText(answer: Record<string, unknown>): string {
  if (answer.error) return String(objectOf(answer.error).message ?? '');
  const { content } = objectOf(answer.result);
  return Array.isArray(content) ? content.map((block: Block) => blockText(block)).join('\n') : '';
}

const filesOf = (name: string, files: Set<string>) => (files.size ? { [name]: [...files].sort().join(',') } : {});

const accessOf = ({ filesRead, filesWritten }: ToolTrace) =>
  filesWritten.size ? 'write' : filesRead.size ? 'read' : 'none';

// Why at the server and not in each tool: it also sees the calls the MCP SDK refuses before a tool runs.
export class ToolCallLog {
  readonly #logger: ILogger;
  readonly #caller: ToolCaller;
  readonly #trace: ToolTrace;
  readonly #open = new Map<unknown, Call>();

  constructor(caller: ToolCaller, logger: ILogger) {
    this.#caller = caller;
    this.#logger = logger;
    this.#trace = newToolTrace(caller.id);
  }

  run<T>(body: unknown, work: () => T): T {
    for (const message of Array.isArray(body) ? body : [body]) this.#started(objectOf(message));
    return inToolTrace(this.#trace, work);
  }

  answered(message: JSONRPCMessage): void {
    const answer = objectOf(message);
    const call = this.#open.get(answer.id);
    if (!call || !('result' in answer || 'error' in answer)) return;
    this.#open.delete(answer.id);
    const ok = !answer.error && objectOf(answer.result).isError !== true;
    this.#finished(call, ok, bytesOf(answer.result ?? answer.error));
    const content = outputText(answer);
    this.#logger.debug('ibis', 'tool.output', this.#textFields(call.tool, content));
    if (!this.#open.size) this.#trace.closed = true;
  }

  // Why: a call that gets no answer (the agent was stopped) must not look as if it never happened.
  ended(): void {
    this.#trace.closed = true;
    for (const call of this.#open.values()) this.#finished(call, false, 0);
    this.#open.clear();
  }

  #started({ id, method, params }: Record<string, unknown>): void {
    if (method !== 'tools/call' || id === undefined) return;
    const { name, arguments: args = {} } = objectOf(params);
    const tool = typeof name === 'string' && TOOL_NAME.test(name) ? name : INVALID_NAME;
    this.#open.set(id, { tool, started: Date.now(), bytesIn: bytesOf(args) });
    this.#logger.debug('ibis', 'tool.input', this.#textFields(tool, JSON.stringify(args)));
  }

  #textFields(tool: string, content: string) {
    return { correlationId: this.#caller.id, tool, length: content.length, content };
  }

  #finished({ tool, started, bytesIn }: Call, ok: boolean, bytesOut: number): void {
    this.#logger.info('ibis', 'tool.finished', {
      correlationId: this.#caller.id,
      kid: this.#caller.kidId,
      kind: this.#caller.kind,
      tool,
      access: accessOf(this.#trace),
      ...filesOf('filesRead', this.#trace.filesRead),
      ...filesOf('filesWritten', this.#trace.filesWritten),
      bytesIn,
      bytesOut,
      durationMs: Date.now() - started,
      ok,
    });
  }
}
