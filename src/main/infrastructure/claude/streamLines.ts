import { appendFile } from 'node:fs';

export type LineReader = { push(chunk: unknown): void; end(): void };

export function lineReader(onEvent: (event: Record<string, unknown>) => void): LineReader {
  let rest = '';
  const take = (raw: string) => {
    const line = raw.trim();
    if (!line) return;
    if (process.env.IBIS_CLAUDE_LOG) appendFile(process.env.IBIS_CLAUDE_LOG, line + '\n', () => {});
    const event = parsed(line);
    if (event) onEvent(event);
  };
  return {
    push(chunk) {
      rest += String(chunk);
      let i: number;
      while ((i = rest.indexOf('\n')) >= 0) {
        take(rest.slice(0, i));
        rest = rest.slice(i + 1);
      }
    },
    end() {
      take(rest);
      rest = '';
    },
  };
}

function parsed(line: string): Record<string, unknown> | null {
  try {
    const event: unknown = JSON.parse(line);
    return event && typeof event === 'object' && !Array.isArray(event) ? (event as Record<string, unknown>) : null;
  } catch {
    // Why silent: a line that is not JSON carries no event and must not stop the stream.
    return null;
  }
}
