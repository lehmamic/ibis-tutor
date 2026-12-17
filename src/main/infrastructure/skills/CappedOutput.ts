export const TRUNCATED = '\n[… output cut off]';

export class CappedOutput {
  readonly #chunks: Buffer[] = [];
  #size = 0;
  #cut = false;
  readonly #limit: number;

  constructor(limit: number) {
    this.#limit = limit;
  }

  add(chunk: Buffer): void {
    const room = this.#limit - this.#size;
    if (room <= 0) {
      this.#cut = true;
      return;
    }
    if (chunk.length > room) this.#cut = true;
    const kept = chunk.subarray(0, room);
    this.#chunks.push(kept);
    this.#size += kept.length;
  }

  text(): string {
    return Buffer.concat(this.#chunks).toString('utf8') + (this.#cut ? TRUNCATED : '');
  }
}
