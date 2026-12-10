import type { ClaudeReply, ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import { askClaude } from './claude.ts';

export class CliClaudeRunner implements IClaudeRunner {
  ask(task: ClaudeTask): Promise<ClaudeReply> {
    return askClaude(task);
  }
}
