// episode.ts – One short conversation with Claude ("episode"). Base for talk and practice.
//
// Ibis does not keep one endless conversation. Each activity is its own small episode:
//   talk      planning, greeting, questions (TalkEpisode in talk.ts)
//   practice  one practice session (PracticeEpisode in practice.ts)
// What Ibis must remember lives in files (plan, journal, events), not in the conversation.
// This class only does the talking: it sends messages to Claude one turn at a time,
// waits for Claude to finish a turn, and notices when Claude is stuck or gone.

import { randomBytes, randomUUID } from 'node:crypto';

import type { TutorStatus } from '../../../shared/views/ibis.ts';
import type { Conversation } from '../claude/claude.ts';
import { currentNumber } from './transcript.ts';

const TURN_LIMIT_MS = 120_000; // Claude must finish a turn within 2 minutes

export abstract class Episode {
  abstract readonly kind: 'talk' | 'practice';
  readonly id = randomUUID();
  readonly token = randomBytes(24).toString('hex'); // the MCP server only answers with this token
  readonly kidId: string;
  status: TutorStatus = 'starting';
  turns = 0; // finished turns, so the host can end a conversation that got long
  okTurns = 0; // turns that worked (0 after a failed start means: Claude is not there)
  error?: string;
  lastActivity = Date.now();
  turnSentNumber = 0; // transcript number when the running turn was sent: later lines Claude has not seen yet
  private conversation: Conversation | null = null;
  private busy = false;
  private queue: string[] = [];
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private turnWaiters: (() => void)[] = [];

  constructor(kidId: string) {
    this.kidId = kidId;
  }

  // Called after every change, so the screen can update.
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

  // Send a message to Claude. If Claude is still busy, it waits and goes with the next one.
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
    this.turnTimer.unref?.(); // a waiting timer must not keep the program alive
  }

  // Claude finished one turn.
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

  // Resolves when the current turn is over (or after `ms`).
  waitForTurn(ms: number): Promise<void> {
    if (!this.busy) return Promise.resolve();
    return new Promise((resolve) => {
      this.turnWaiters.push(resolve);
      setTimeout(resolve, ms).unref?.();
    });
  }

  // Claude stopped (or never started).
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

  // End the conversation. Nothing is sent to the screen any more.
  stop(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.conversation?.stop();
    if (this.status !== 'done') this.status = 'failed';
  }

  protected markDone(): void {
    this.status = 'done';
    if (this.turnTimer) clearTimeout(this.turnTimer);
    setTimeout(() => this.conversation?.stop(), 500).unref?.(); // let Claude finish its last tool call
  }
}
