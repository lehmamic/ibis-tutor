// ParentsLock.ts – After the right password, the parents' area stays open for 15 minutes; every parents' action
// makes it 15 minutes again, but never longer than one hour after the password, so a kid cannot keep it open by
// clicking. For adults (settings mode "adults") there is no lock: everyone may do everything.
import { isAdults } from '../settings/settings.ts';

const UNLOCKED_MS = 15 * 60_000;
const UNLOCKED_MAX_MS = 60 * 60_000;

export class ParentsLock {
  #until = 0;
  #loginAt = 0;

  private readonly adults: () => boolean;
  private readonly now: () => number;

  constructor(adults: () => boolean = isAdults, now: () => number = Date.now) {
    this.adults = adults;
    this.now = now;
  }

  isOpen(): boolean {
    return this.adults() || this.now() < this.#until;
  }

  unlock(): void {
    this.#loginAt = this.now();
    this.#until = this.#loginAt + UNLOCKED_MS;
  }

  lock(): void {
    this.#until = 0;
  }

  touch(): void {
    if (!this.adults()) this.#until = Math.min(this.now() + UNLOCKED_MS, this.#loginAt + UNLOCKED_MAX_MS);
  }
}

export const parentsLock = new ParentsLock();
