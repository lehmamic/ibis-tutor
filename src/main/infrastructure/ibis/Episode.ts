import { randomBytes, randomUUID } from 'node:crypto';

import type { TutorStatus } from '../../../shared/views/ibis.ts';
import type { Conversation } from '../claude/claude.ts';
import { currentNumber } from './transcript.ts';

const TURN_LIMIT_MS = 120_000;

export abstract class Episode {
  abstract readonly kind: 'talk' | 'practice';
  readonly id = randomUUID();
  // Why: the MCP server answers only requests that carry this token.
  readonly token = randomBytes(24).toString('hex');
  readonly kidId: string;
  status: TutorStatus = 'starting';
  turns = 0;
  okTurns = 0;
  error?: string;
  lastActivity = Date.now();
  turnSentNumber = 0;
  private conversation: Conversation | null = null;
  private busy = false;
  private queue: string[] = [];
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private turnWaiters: (() => void)[] = [];

  constructor(kidId: string) {
    this.kidId = kidId;
  }

  protected abstract changed(): void;

  get isBusy(): boolean {
    return this.busy || this.queue.length > 0;
  }
  get isOpen(): boolean {
    return this.status !== 'done' && this.status !== 'failed';
  }

  connect(conversation: Conversation): void {
    this.conversation = conversation;
  }

  tell(text: string): void {
    if (!this.conversation || !this.isOpen) return;
    this.lastActivity = Date.now();
    this.queue.push(text);
    if (!this.busy) this.sendQueue();
    this.changed();
  }

  private sendQueue(): void {
    if (!this.queue.length || !this.conversation) return;
    const text = this.queue.join('\n');
    this.queue = [];
    this.busy = true;
    this.turnSentNumber = currentNumber();
    if (this.status !== 'starting') this.status = 'thinking';
    this.conversation.send(text);
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => this.fail('Ibis antwortet gerade nicht.'), TURN_LIMIT_MS);
    // Why: a waiting timer must not keep the program alive.
    this.turnTimer.unref?.();
  }

  turnEnded(ok: boolean, error?: string): void {
    this.busy = false;
    this.turns++;
    if (this.turnTimer) clearTimeout(this.turnTimer);
    for (const w of this.turnWaiters.splice(0)) w();
    if (!ok) return this.fail(error || 'Ibis hatte ein Problem.');
    this.okTurns++;
    if (!this.isOpen) return;
    this.status = 'waiting';
    if (this.queue.length) this.sendQueue();
    this.changed();
  }

  waitForTurn(ms: number): Promise<void> {
    if (!this.busy) return Promise.resolve();
    return new Promise((resolve) => {
      this.turnWaiters.push(resolve);
      setTimeout(resolve, ms).unref?.();
    });
  }

  exited(error?: string): void {
    if (this.status !== 'done') this.fail(error || 'Ibis hat das Gespräch verlassen.');
  }

  protected fail(error: string): void {
    if (this.status === 'done') return;
    this.status = 'failed';
    this.error = error;
    this.busy = false;
    if (this.turnTimer) clearTimeout(this.turnTimer);
    for (const w of this.turnWaiters.splice(0)) w();
    this.conversation?.stop();
    this.changed();
  }

  stop(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.conversation?.stop();
    if (this.status !== 'done') this.status = 'failed';
  }

  protected markDone(): void {
    this.status = 'done';
    if (this.turnTimer) clearTimeout(this.turnTimer);
    // Why: the delay lets Claude finish its last tool call.
    setTimeout(() => this.conversation?.stop(), 500).unref?.();
  }
}
