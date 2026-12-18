import type { AgentLimit } from '../../../../shared/views/setup.ts';
import type { AgentId } from '../../../domain/agents/types.ts';

export const FIXED_LOCK_MS = 15 * 60_000;
const LONGEST_TIMER_MS = 2 ** 31 - 1;

type Entry = { level: AgentLimit['level']; until: number; resetsAt?: string };

const future = (resetsAt: string | undefined): number | undefined => {
  const at = resetsAt ? Date.parse(resetsAt) : NaN;
  return at > Date.now() ? at : undefined;
};

// Why only in memory: after a restart one refused call costs no quota and brings the lock back with a fresh reset,
// while a stored lock could outlive a bought upgrade or another login (ADR-035).
export class AgentLimits {
  readonly #entries = new Map<AgentId, Entry>();
  readonly #timers = new Map<AgentId, ReturnType<typeof setTimeout>>();
  readonly #listeners: (() => void)[] = [];

  // Why the longer lock stays: a failure without a reset knows less than an earlier one that named it.
  lock(id: AgentId, resetsAt?: string): string {
    const locked = Date.parse(this.lockedUntil(id) ?? '') || 0;
    const until = future(resetsAt) ?? Math.max(locked, Date.now() + FIXED_LOCK_MS);
    const text = new Date(until).toISOString();
    this.#set(id, { level: 'exhausted', until, resetsAt: text });
    return text;
  }

  extend(id: AgentId, resetsAt: string): void {
    const locked = this.#entry(id);
    const until = future(resetsAt);
    if (locked?.level === 'exhausted' && until && until > locked.until) this.lock(id, resetsAt);
  }

  warn(id: AgentId, resetsAt?: string): void {
    if (this.lockedUntil(id)) return;
    const until = future(resetsAt);
    this.#set(id, {
      level: 'warning',
      until: until ?? Date.now() + FIXED_LOCK_MS,
      ...(until ? { resetsAt } : {}),
    });
  }

  clear(id: AgentId): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    if (this.#entries.delete(id)) this.#changed();
  }

  lockedUntil(id: AgentId): string | undefined {
    const entry = this.#entry(id);
    return entry?.level === 'exhausted' ? entry.resetsAt : undefined;
  }

  of(id: AgentId): AgentLimit | undefined {
    const entry = this.#entry(id);
    return entry && { level: entry.level, ...(entry.resetsAt ? { resetsAt: entry.resetsAt } : {}) };
  }

  onChange(listener: () => void): void {
    this.#listeners.push(listener);
  }

  #entry(id: AgentId): Entry | undefined {
    const entry = this.#entries.get(id);
    return entry && entry.until > Date.now() ? entry : undefined;
  }

  #set(id: AgentId, entry: Entry): void {
    const before = this.of(id);
    this.#entries.set(id, entry);
    this.#watch(id, entry.until);
    const now = this.of(id);
    if (before?.level !== now?.level || before?.resetsAt !== now?.resetsAt) this.#changed();
  }

  #watch(id: AgentId, until: number): void {
    clearTimeout(this.#timers.get(id));
    const timer = setTimeout(
      () => (until > Date.now() ? this.#watch(id, until) : this.clear(id)),
      Math.min(Math.max(0, until - Date.now()), LONGEST_TIMER_MS),
    );
    timer.unref?.();
    this.#timers.set(id, timer);
  }

  #changed(): void {
    for (const listener of this.#listeners) listener();
  }
}
