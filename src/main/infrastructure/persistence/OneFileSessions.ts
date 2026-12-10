import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { AggregateSessions } from './AggregateSessions.ts';

type Aggregate<K extends string, T> = { takeEvents(): DomainEvent[]; toFiles(): Record<K, T> };

export abstract class OneFileSessions<K extends string, T, A extends Aggregate<K, T>> extends AggregateSessions<
  Record<K, T>,
  A
> {
  protected readonly fileNames: readonly K[];
  readonly #key: K;
  readonly #restore: (kidId: string, value: T) => A;

  protected constructor(key: K, restore: (kidId: string, value: T) => A) {
    super();
    this.#key = key;
    this.fileNames = [key];
    this.#restore = restore;
  }

  protected abstract readValue(kidId: string): Promise<T>;
  protected abstract writeValue(kidId: string, value: T): Promise<void>;

  protected async readFiles(kidId: string): Promise<Record<K, T>> {
    return { [this.#key]: await this.readValue(kidId) } as Record<K, T>;
  }

  protected writeFile<N extends K>(kidId: string, _name: N, content: Record<K, T>[N]): Promise<void> {
    return this.writeValue(kidId, content);
  }

  protected restore(kidId: string, files: Record<K, T>): A {
    return this.#restore(kidId, files[this.#key]);
  }
}
