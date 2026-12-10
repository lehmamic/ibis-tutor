import type { ILogger, LogFields } from '../../application/abstractions/ILogger.ts';
import type { IStartupTimeline } from '../../application/abstractions/IStartupTimeline.ts';
import { appLogger } from './SwitchableLogger.ts';

export type StartupMark = { event: string; msSinceStart: number };

export class StartupTimeline implements IStartupTimeline {
  readonly #logger: ILogger;
  readonly #now: () => number;
  readonly #marks: StartupMark[] = [];
  readonly #waiting = new Map<string, (() => void)[]>();

  constructor(logger: ILogger, now: () => number = () => performance.now()) {
    this.#logger = logger;
    this.#now = now;
  }

  mark(event: string, fields: LogFields = {}): void {
    const msSinceStart = Math.round(this.#now());
    this.#marks.push({ event, msSinceStart });
    this.#logger.info('startup', event, { ...fields, msSinceStart });
    for (const wake of this.#waiting.get(event) ?? []) wake();
    this.#waiting.delete(event);
  }

  marks(): StartupMark[] {
    return [...this.#marks];
  }

  reached(event: string): Promise<void> {
    if (this.#marks.some((m) => m.event === event)) return Promise.resolve();
    return new Promise((resolve) => this.#waiting.set(event, [...(this.#waiting.get(event) ?? []), resolve]));
  }
}

export const startupTimeline = new StartupTimeline(appLogger);
