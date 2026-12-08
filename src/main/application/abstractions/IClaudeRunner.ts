// IClaudeRunner.ts – Claude Code for one clear task: an instruction, a question, the folder it may work in and the
// tools it may use. One answer back (text), or why there is none.
export type ClaudeTask = {
  instructions: string;
  prompt: string;
  folder: string;
  tools?: string[];
  timeLimitMs?: number;
};

export type ClaudeReply = { ok: true; text: string } | { ok: false; error: string };

export interface IClaudeRunner {
  ask(task: ClaudeTask): Promise<ClaudeReply>;
}
