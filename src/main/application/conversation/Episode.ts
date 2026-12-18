import type { TutorStatus } from '../../../shared/views/ibis.ts';
import type { AgentSession } from '../abstractions/IAgent.ts';
import type { IEpisodeKeys } from '../abstractions/IEpisodeKeys.ts';
import type { ITranscript } from '../abstractions/ITranscript.ts';

const TURN_LIMIT_MS = 120_000;
const MARK_DONE_DELAY_MS = 500;
export const NOT_ANSWERING = 'Ibis antwortet gerade nicht.';
export const HAD_A_PROBLEM = 'Ibis hatte ein Problem.';
export const LEFT_THE_TALK = 'Ibis hat das Gespräch verlassen.';

export type EpisodePorts = { keys: IEpisodeKeys; transcript: Pick<ITranscript, 'lastNumber'> };

export abstract class Episode {
  abstract readonly kind: 'talk' | 'practice';
  readonly id: string;
  // Why: the MCP server answers only requests that carry this token.
  readonly token: string;
  readonly kidId: string;
  protected readonly ports: EpisodePorts;
  status: TutorStatus = 'starting';
  turns = 0;
  okTurns = 0;
  error?: string;
  turnSentNumber = 0;
  private conversation: AgentSession | null = null;
  private busy = false;
  private queue: string[] = [];
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private turnWaiters: (() => void)[] = [];

  constructor(kidId: string, ports: EpisodePorts) {
    this.kidId = kidId;
    this.ports = ports;
    this.id = ports.keys.newId();
    this.token = ports.keys.newToken();
  }

  protected abstract changed(): void;

  get isBusy(): boolean {
    return this.busy || this.queue.length > 0;
  }
  get isOpen(): boolean {
    return this.status !== 'done' && this.status !== 'failed';
  }

  connect(conversation: AgentSession): void {
    this.conversation = conversation;
  }

  tell(text: string): void {
    if (!this.conversation || !this.isOpen) return;
    this.queue.push(text);
    if (!this.busy) this.sendQueue();
    this.changed();
  }

  private sendQueue(): void {
    if (!this.queue.length || !this.conversation) return;
    const text = this.queue.join('\n');
    this.queue = [];
    this.busy = true;
    this.turnSentNumber = this.ports.transcript.lastNumber();
    if (this.status !== 'starting') this.status = 'thinking';
    this.conversation.send(text);
    this.startTurnTimer();
  }

  private startTurnTimer(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => this.fail(NOT_ANSWERING), TURN_LIMIT_MS);
    // Why: a waiting timer must not keep the program alive.
    this.turnTimer.unref?.();
  }

  // Why: the next agent starts the same message anew, so it gets the whole time of a turn.
  agentChanged(): void {
    if (this.busy) this.startTurnTimer();
  }

  turnEnded(ok: boolean, error?: string): void {
    this.busy = false;
    this.turns++;
    if (this.turnTimer) clearTimeout(this.turnTimer);
    for (const w of this.turnWaiters.splice(0)) w();
    if (!ok) return this.fail(error || HAD_A_PROBLEM);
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
    if (this.status !== 'done') this.fail(error || LEFT_THE_TALK);
  }

  protected fail(error: string): void {
    if (this.status === 'done') return;
    this.status = 'failed';
    this.error = error;
    this.busy = false;
    if (this.turnTimer) clearTimeout(this.turnTimer);
    for (const w of this.turnWaiters.splice(0)) w();
    this.conversation?.close();
    this.changed();
  }

  stop(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.conversation?.close();
    if (this.status !== 'done') this.status = 'failed';
  }

  protected markDone(): void {
    this.status = 'done';
    if (this.turnTimer) clearTimeout(this.turnTimer);
    // Why: the delay lets the agent finish its last tool call.
    setTimeout(() => this.conversation?.close(), MARK_DONE_DELAY_MS).unref?.();
  }
}
