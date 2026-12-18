import type { ToolsJob, ToolsJobError } from '../../../shared/views/setup.ts';
import type { AgentCommand } from '../../application/abstractions/IAgentSetup.ts';
import { ALREADY_RUNNING } from '../../application/setup/messages.ts';
import { KidError } from '../../domain/KidError.ts';
import { stripAnsi } from '../system/stripAnsi.ts';
import type { Running, ToolsEngine } from './setupEngine.ts';

export const JOB_TIMEOUT_MS = 10 * 60_000;
const KEEP_OUTPUT_CHARS = 3000;

export type JobResult = { ok: true } | { ok: false; error: ToolsJobError };

export type SetupJob = {
  kind: ToolsJob['kind'];
  agentId?: string;
  command: AgentCommand;
  read?: (output: string) => Pick<ToolsJob, 'url' | 'codeWanted'>;
  done: (code: number | null, missing: boolean) => Promise<JobResult>;
};

export class SetupJobs {
  readonly #engine: ToolsEngine;
  readonly #changed: () => void;
  #job: ToolsJob | null = null;
  #running: Running | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(engine: ToolsEngine, changed: () => void) {
    this.#engine = engine;
    this.#changed = changed;
  }

  get current(): ToolsJob | null {
    return this.#job;
  }

  get runningLogin(): ToolsJob | null {
    return this.#running && this.#job?.kind === 'login' ? this.#job : null;
  }

  start({ kind, agentId, command, read, done }: SetupJob): void {
    if (this.#running) throw new KidError(ALREADY_RUNNING);
    this.#job = { kind, ...(agentId ? { agentId } : {}), running: true, output: '' };
    const handle = this.#engine.start(
      command.cmd,
      command.args,
      {
        output: (text) => {
          if (!this.#job || this.#running !== handle) return;
          const output = (this.#job.output + stripAnsi(text)).slice(-KEEP_OUTPUT_CHARS);
          const found = read?.(output) ?? {};
          // Why: the old link may have scrolled out of the kept output.
          this.#job = { ...this.#job, output, url: found.url ?? this.#job.url, codeWanted: found.codeWanted };
          this.#changed();
        },
        exit: async (code, missing) => {
          if (this.#running !== handle) return;
          this.#stopTimer();
          // Why finish only after done(): still "running" meanwhile, so no second job starts
          // and «Abbrechen» still works.
          const result = await done(code, missing);
          if (this.#running !== handle) return;
          this.#finish(result);
        },
      },
      command.env,
    );
    this.#running = handle;
    this.#timer = setTimeout(() => {
      if (this.#running !== handle) return;
      handle.kill();
      this.#finish({ ok: false, error: 'tooSlow' });
    }, JOB_TIMEOUT_MS);
    this.#timer.unref?.();
    this.#changed();
  }

  write(text: string): void {
    this.#running?.write(text);
  }

  cancel(): void {
    if (!this.#running) return;
    this.#running.kill();
    this.#finish({ ok: false, error: 'cancelled' });
  }

  stop(): void {
    this.#running?.kill();
    this.#running = null;
    this.#stopTimer();
  }

  #stopTimer(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
  }

  #finish(result: JobResult): void {
    this.#stopTimer();
    this.#running = null;
    if (this.#job)
      this.#job = {
        ...this.#job,
        running: false,
        ok: result.ok,
        error: result.ok ? undefined : result.error,
        codeWanted: false,
      };
    this.#changed();
  }
}
