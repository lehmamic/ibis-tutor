import path from 'node:path';

import type { AgentActivity } from '../../../application/abstractions/IAgent.ts';

export type Block = {
  type?: unknown;
  id?: unknown;
  name?: unknown;
  input?: unknown;
  tool_use_id?: unknown;
  is_error?: unknown;
};

export const blocksOf = (event: Record<string, unknown>): Block[] => {
  const message = event.message;
  const content = message && typeof message === 'object' ? (message as { content?: unknown }).content : undefined;
  return Array.isArray(content) ? content.filter((b): b is Block => !!b && typeof b === 'object') : [];
};

export const field = (input: unknown, key: string): string | undefined => {
  const value = input && typeof input === 'object' ? (input as Record<string, unknown>)[key] : undefined;
  return typeof value === 'string' ? value : undefined;
};

export const skillOf = (input: unknown): string | undefined =>
  field(input, 'skill') ?? field(input, 'command') ?? field(input, 'name');

const startsText = (event: Record<string, unknown>): boolean => {
  const inner = event.event;
  if (!inner || typeof inner !== 'object') return false;
  const { type, content_block: block } = inner as { type?: unknown; content_block?: unknown };
  return type === 'content_block_start' && field(block, 'type') === 'text';
};

export const DRAW_TOOL = 'mcp__ibis__draw_representation';

// Why a reader per call: a Read's result arrives in a later event and names only the id of its tool call.
export function activityReader(
  onActivity: (activity: AgentActivity) => void,
): (event: Record<string, unknown>) => void {
  const reads = new Map<string, string>();
  return (event) => {
    if (event.type === 'stream_event') {
      if (startsText(event)) onActivity({ type: 'answer' });
      return;
    }
    for (const block of blocksOf(event)) {
      if (event.type === 'assistant' && block.type === 'tool_use') toolUse(block, reads, onActivity);
      if (event.type === 'user' && block.type === 'tool_result') toolResult(block, reads, onActivity);
    }
  };
}

function toolUse(block: Block, reads: Map<string, string>, onActivity: (activity: AgentActivity) => void): void {
  if (block.name === 'Read') {
    const filePath = field(block.input, 'file_path');
    if (!filePath) return;
    const file = path.basename(filePath);
    if (typeof block.id === 'string') reads.set(block.id, file);
    onActivity({ type: 'read', file });
  } else if (block.name === DRAW_TOOL) {
    onActivity({ type: 'drawing' });
  } else if (block.name === 'Skill') {
    const name = skillOf(block.input);
    if (name) onActivity({ type: 'skill', name });
  }
}

function toolResult(block: Block, reads: Map<string, string>, onActivity: (activity: AgentActivity) => void): void {
  const id = typeof block.tool_use_id === 'string' ? block.tool_use_id : '';
  const file = reads.get(id);
  if (!file) return;
  reads.delete(id);
  onActivity({ type: block.is_error === true ? 'readFailed' : 'readDone', file });
}
