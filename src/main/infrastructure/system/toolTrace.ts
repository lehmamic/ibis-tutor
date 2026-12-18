import { AsyncLocalStorage } from 'node:async_hooks';

export type ToolTrace = {
  readonly callId: string;
  readonly filesRead: Set<string>;
  readonly filesWritten: Set<string>;
  closed: boolean;
};

const traces = new AsyncLocalStorage<ToolTrace>();

export const newToolTrace = (callId: string): ToolTrace => ({
  callId,
  filesRead: new Set(),
  filesWritten: new Set(),
  closed: false,
});

export const inToolTrace = <T>(trace: ToolTrace, work: () => T): T => traces.run(trace, work);

export const tracedCallId = (): string | undefined => traces.getStore()?.callId;

// Why closed: a job that a tool started runs on in the same context, but its files are not the tool's.
const openTrace = (): ToolTrace | undefined => {
  const trace = traces.getStore();
  return trace?.closed ? undefined : trace;
};

export const noteFileRead = (file: string): void => void openTrace()?.filesRead.add(file);
export const noteFileWritten = (file: string): void => void openTrace()?.filesWritten.add(file);
