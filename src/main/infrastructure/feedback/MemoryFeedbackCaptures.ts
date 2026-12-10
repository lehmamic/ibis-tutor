import type { FeedbackCapture, IFeedbackCaptures } from '../../application/abstractions/IFeedback.ts';

export class MemoryFeedbackCaptures implements IFeedbackCaptures {
  #current: { id: string; capture: FeedbackCapture } | null = null;

  keep(id: string, capture: FeedbackCapture): void {
    this.#current = { id, capture };
  }

  get(id: string): FeedbackCapture | null {
    return this.#current?.id === id ? this.#current.capture : null;
  }

  drop(id: string): void {
    if (this.#current?.id === id) this.#current = null;
  }
}
