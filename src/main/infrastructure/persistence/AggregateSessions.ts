import type { IUnitOfWorkParticipant } from '../../application/abstractions/IUnitOfWork.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';

type Aggregate<F> = { takeEvents(): DomainEvent[]; toFiles(): F };
type Session<A, F> = { aggregate: A; saved: Record<keyof F, string> } | null;

export abstract class AggregateSessions<F extends object, A extends Aggregate<F>> implements IUnitOfWorkParticipant {
  readonly #sessions = new Map<string, Session<A, F>>();

  protected abstract readonly fileNames: readonly (keyof F)[];
  protected abstract readFiles(kidId: string): Promise<F>;
  protected abstract writeFile<N extends keyof F>(kidId: string, name: N, content: F[N]): Promise<void>;
  protected abstract restore(kidId: string, files: F): A;

  #snapshot(files: F): Record<keyof F, string> {
    return Object.fromEntries(this.fileNames.map((n) => [n, JSON.stringify(files[n])])) as Record<keyof F, string>;
  }

  begin(kidId: string): void {
    if (this.#sessions.has(kidId)) throw new Error(`A unit of work for ${kidId} is open already`);
    this.#sessions.set(kidId, null);
  }

  async load(kidId: string): Promise<A> {
    if (!this.#sessions.has(kidId))
      throw new Error('An aggregate is loaded for a change only inside a command (UnitOfWork)');
    const open = this.#sessions.get(kidId);
    if (open) return open.aggregate;
    const files = await this.readFiles(kidId);
    const session = { saved: this.#snapshot(files), aggregate: this.restore(kidId, files) };
    this.#sessions.set(kidId, session);
    return session.aggregate;
  }

  async read(kidId: string): Promise<A> {
    return this.restore(kidId, await this.readFiles(kidId));
  }

  // Why: another owner that needs this aggregate inside a command must see the change the command made, not the file.
  async current(kidId: string): Promise<A> {
    return this.#sessions.get(kidId)?.aggregate ?? this.read(kidId);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return this.#sessions.get(kidId)?.aggregate.takeEvents() ?? [];
  }

  async commit(kidId: string): Promise<void> {
    const session = this.#sessions.get(kidId);
    if (!session) return;
    const files = session.aggregate.toFiles();
    const now = this.#snapshot(files);
    for (const name of this.fileNames)
      if (now[name] !== session.saved[name]) await this.writeFile(kidId, name, files[name]);
    session.saved = now;
  }

  end(kidId: string): void {
    this.#sessions.delete(kidId);
  }
}
