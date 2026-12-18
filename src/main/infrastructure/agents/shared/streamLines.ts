import { appendFile } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

export type LineReader = { push(chunk: unknown): void; end(): void };

export function lineReader(
  onEvent: (event: Record<string, unknown>) => void,
  onText: (line: string) => void = () => {},
): LineReader {
  // Why a decoder: a UTF-8 character split across two chunks must not turn into U+FFFD.
  const decoder = new StringDecoder('utf8');
  let rest = '';
  const take = (raw: string) => {
    const line = raw.trim();
    if (!line) return;
    if (process.env.IBIS_CLAUDE_LOG) appendFile(process.env.IBIS_CLAUDE_LOG, line + '\n', () => {});
    const event = parsed(line);
    if (event) onEvent(event);
    else if (!isCutEvent(line)) onText(line);
  };
  const split = () => {
    let i: number;
    while ((i = rest.indexOf('\n')) >= 0) {
      take(rest.slice(0, i));
      rest = rest.slice(i + 1);
    }
  };
  return {
    push(chunk) {
      rest += Buffer.isBuffer(chunk) ? decoder.write(chunk) : String(chunk);
      split();
    },
    end() {
      rest += decoder.end();
      split();
      take(rest);
      rest = '';
    },
  };
}

// Why: a process that dies while it writes leaves half an event, and that can hold a part of the answer.
const isCutEvent = (line: string): boolean => line.startsWith('{');

function parsed(line: string): Record<string, unknown> | null {
  try {
    const event: unknown = JSON.parse(line);
    return event && typeof event === 'object' && !Array.isArray(event) ? (event as Record<string, unknown>) : null;
  } catch {
    // Why silent: a line that is not JSON is text or a cut event and must not stop the stream.
    return null;
  }
}
