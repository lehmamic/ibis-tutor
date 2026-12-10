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
