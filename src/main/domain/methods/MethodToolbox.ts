import type { LearningMethod } from './LearningMethod.ts';

export class MethodToolbox {
  readonly #methods: readonly LearningMethod[];

  constructor(methods: readonly [LearningMethod, ...LearningMethod[]]) {
    this.#methods = methods;
  }

  list(): { id: string; name: string }[] {
    return this.#methods.map(({ id, name }) => ({ id, name }));
  }

  has(id: string): boolean {
    return this.#methods.some((m) => m.id === id);
  }

  // Why the first one for an unknown id: a file of a newer version may name a method this version does not have.
  ofTopic(topic: { method?: string } | undefined): LearningMethod {
    return this.#methods.find((m) => m.id === topic?.method) ?? this.#methods[0];
  }
}
