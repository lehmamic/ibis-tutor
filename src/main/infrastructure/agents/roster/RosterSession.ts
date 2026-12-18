import type { AgentConversationJob, AgentEvent, AgentSession } from '../../../application/abstractions/IAgent.ts';
import type { AgentRefusal } from '../../../domain/agents/chooseAgent.ts';
import type { AgentId } from '../../../domain/agents/types.ts';
import type { AgentPool, Needs, Tried } from './AgentPool.ts';

const NEEDS: Needs = { multiTurn: true, skills: true };

type Run = { id: AgentId; session?: AgentSession };

export class RosterSession implements AgentSession {
  readonly #pool: AgentPool;
  readonly #job: AgentConversationJob;
  readonly #tried: Tried = new Map();
  #run: Run | null = null;
  #unfinished: string | undefined;
  #closed = false;

  constructor(pool: AgentPool, job: AgentConversationJob) {
    this.#pool = pool;
    this.#job = job;
    const choice = pool.choose(NEEDS);
    if ('reason' in choice) {
      queueMicrotask(() => this.#refuse(choice));
      return;
    }
    if (choice.insteadOf) this.#announce(choice.insteadOf, choice.id);
    this.#open(choice.id);
  }

  // Why no way back in between: each switch costs a recap, and the next conversation starts with the first agent again.
  send(text: string): void {
    const run = this.#run;
    if (this.#closed || !run) return;
    this.#tried.clear();
    this.#unfinished = text;
    const next = this.#pool.isLocked(run.id) ? this.#pool.choose(NEEDS) : null;
    if (next && !('reason' in next)) this.#switch(run, next.id);
    else run.session?.send(text);
  }

  cancel(): void {
    this.#closed = true;
    this.#run?.session?.cancel();
  }

  close(): void {
    this.#closed = true;
    this.#run?.session?.close();
  }

  #open(id: AgentId): Run {
    const run: Run = { id };
    this.#run = run;
    run.session = this.#pool.agent(id).converse({ ...this.#job, onEvent: (event) => this.#hear(run, event) });
    return run;
  }

  #hear(run: Run, event: AgentEvent): void {
    if (this.#closed || run !== this.#run) return;
    if (event.type === 'limit' && event.level === 'warning') this.#pool.warned(run.id, event.resetsAt);
    if (event.type === 'error') {
      if (event.setup) this.#pool.recheck();
      if (event.kind === 'exhausted' && this.#usedUp(run, event.resetsAt)) return;
    }
    if (event.type === 'done' || event.type === 'error') {
      this.#unfinished = undefined;
      if (event.ended) this.#closed = true;
    }
    this.#job.onEvent(event);
  }

  #usedUp(run: Run, resetsAt: string | undefined): boolean {
    this.#tried.set(run.id, this.#pool.usedUp(run.id, resetsAt));
    if (this.#unfinished === undefined) return false;
    const choice = this.#pool.choose(NEEDS, this.#tried);
    if ('reason' in choice) {
      run.session?.cancel();
      this.#refuse(choice);
    } else this.#switch(run, choice.id);
    return true;
  }

  // Why the old session ends first: both use the token of the same episode, and only one of them may act with it.
  #switch(from: Run, to: AgentId): void {
    from.session?.cancel();
    this.#announce(from.id, to);
    this.#job.onEvent({ type: 'activity', activity: { type: 'agent', agent: to, insteadOf: from.id } });
    const text = [this.#job.recap(), this.#unfinished].filter(Boolean).join('\n\n');
    this.#open(to).session?.send(text);
  }

  #announce(from: AgentId, to: AgentId): void {
    const { kind, kidId, appTools } = this.#job;
    this.#pool.switched(from, to, { kind, kid: kidId, correlationId: appTools.callId });
  }

  #refuse(choice: AgentRefusal): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#job.onEvent({ type: 'error', ...this.#pool.refusal(choice, NEEDS), ended: true });
  }
}
