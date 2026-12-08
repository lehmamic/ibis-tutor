// CliClaudeRunner.ts – Claude Code as a program on this computer (claude.ts, askClaude): the model from the settings,
// our skills, nothing from the computer's own Claude setup.
import { askClaude } from "../../claude.ts";
import type { ClaudeReply, ClaudeTask, IClaudeRunner } from "../../application/abstractions/IClaudeRunner.ts";

export class CliClaudeRunner implements IClaudeRunner {
  ask(task: ClaudeTask): Promise<ClaudeReply> {
    return askClaude(task);
  }
}
