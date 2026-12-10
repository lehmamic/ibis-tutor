import type { ILogger } from '../../application/abstractions/ILogger.ts';

export class KidGate {
  readonly #logger: ILogger;
  readonly #preparing = new Map<string, Promise<void>>();
  #listed: Promise<void> = Promise.resolve();

  constructor(logger: ILogger) {
    this.#logger = logger;
  }

  prepareAll(kidIds: Promise<string[]>, work: (kidId: string) => Promise<void>): Promise<void> {
    const started = kidIds.then((ids) => ids.map((kidId) => this.#prepare(kidId, work)));
    this.#listed = started.then(
      () => {},
      (e: unknown) => this.#logger.error('startup', 'kids.list.failed', {}, e),
    );
    return started
      .then((all) => Promise.all(all))
      .then(
        () => {},
        // Why silent: each failure is already logged in #listed or #prepare.
        () => {},
      );
  }

  async ready(kidId: unknown): Promise<void> {
    if (typeof kidId !== 'string') return;
    await this.#listed;
    await this.#preparing.get(kidId);
  }

  #prepare(kidId: string, work: (kidId: string) => Promise<void>): Promise<void> {
    const done = work(kidId).catch((e: unknown) =>
      this.#logger.error('startup', 'kid.prepare.failed', { kid: kidId }, e),
    );
    this.#preparing.set(kidId, done);
    return done;
  }
}
