import type { ClaudeReply, ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import { claudeCall, type ClaudeCallSettings } from '../agents/claude/claudeCall.ts';
import { askClaude, type AskOptions } from './claude.ts';

export class CliClaudeRunner implements IClaudeRunner {
  readonly #ask: (options: AskOptions) => Promise<ClaudeReply>;
  readonly #call: () => ClaudeCallSettings;

  constructor(ask: (options: AskOptions) => Promise<ClaudeReply> = askClaude, call = claudeCall) {
    this.#ask = ask;
    this.#call = call;
  }

  // Why the settings are read per call: a change in the parents' settings counts for the next job.
  // Why a job's own effort wins: the avatar needs low for its time limit, a lesson needs high for depth.
  ask(task: ClaudeTask): Promise<ClaudeReply> {
    const { model, effort } = this.#call();
    return this.#ask({ ...task, model, effort: task.effort ?? effort });
  }
}
