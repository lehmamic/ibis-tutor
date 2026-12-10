import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { AfterCommitStep, IAfterCommit } from '../abstractions/IAfterCommit.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IUnitOfWorkParticipant } from '../abstractions/IUnitOfWork.ts';

// Why a participant: it is the last one to commit, so its steps run only after every file of the command is saved.
export class AfterCommitQueue implements IAfterCommit, IUnitOfWorkParticipant {
  private readonly logger: ILogger;
  readonly #queues = new Map<string, AfterCommitStep[]>();

  constructor(logger: ILogger) {
    this.logger = logger;
  }

  async run(kidId: string, step: AfterCommitStep): Promise<void> {
    const queue = this.#queues.get(kidId);
    if (queue) queue.push(step);
    else await this.#runSafely(kidId, step);
  }

  begin(kidId: string): void {
    this.#queues.set(kidId, []);
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    const steps = this.#queues.get(kidId) ?? [];
    this.#queues.delete(kidId);
    for (const step of steps) await this.#runSafely(kidId, step);
  }

  end(kidId: string): void {
    this.#queues.delete(kidId);
  }

  async #runSafely(kidId: string, step: AfterCommitStep): Promise<void> {
    try {
      await step();
    } catch (error) {
      // Why only logged: the command is saved already; the next turn of the conversation shows the saved state.
      this.logger.error(`After-commit step failed for ${kidId}`, error);
    }
  }
}
