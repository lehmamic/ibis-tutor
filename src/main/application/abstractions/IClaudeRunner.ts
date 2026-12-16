import type { ClaudeAnswer } from '../../../shared/views/setup.ts';
import type { JobActivity } from '../../domain/material/jobProgress.ts';

export type ClaudeCallKind =
  | 'avatar'
  | 'material'
  | 'exercises'
  | 'worksheetCheck'
  | 'sheetDiagnosis'
  | 'sourceSearch'
  | 'representation'
  | 'lesson'
  | 'reference'
  | 'test';

export type ClaudeEffort = 'low' | 'medium' | 'high';

export type ClaudeTask = {
  kind: ClaudeCallKind;
  instructions: string;
  prompt: string;
  folder: string;
  tools?: string[];
  effort?: ClaudeEffort;
  timeLimitMs?: number;
  signal?: AbortSignal;
  onActivity?: (activity: ClaudeActivity) => void;
  mcp?: { config: object; tools: string[] };
};

export type ClaudeActivity = Exclude<JobActivity, { type: 'files' }>;

export type ClaudeReply = ClaudeAnswer;

export interface IClaudeRunner {
  ask(task: ClaudeTask): Promise<ClaudeReply>;
}
