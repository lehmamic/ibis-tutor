import type { ClaudeAnswer } from '../../../shared/views/setup.ts';

export type ClaudeCallKind = 'avatar' | 'material' | 'exercises' | 'worksheetCheck' | 'test';

export type ClaudeTask = {
  kind: ClaudeCallKind;
  instructions: string;
  prompt: string;
  folder: string;
  tools?: string[];
  timeLimitMs?: number;
  signal?: AbortSignal;
};

export type ClaudeReply = ClaudeAnswer;

export interface IClaudeRunner {
  ask(task: ClaudeTask): Promise<ClaudeReply>;
}
