import path from 'node:path';

import { SKILL_NAME } from '../../../application/abstractions/ISkillScripts.ts';
import { AGENT_SKILLS, CLAUDE_SKILLS } from '../skillStore.ts';
import { type Block, blocksOf, field, skillOf } from './claudeActivity.ts';

export const INVALID_NAME = 'invalid';
const STORE_FILE = /^[A-Za-z0-9._/-]+$/;

export type FilePlace = 'skills' | 'kid' | 'other';
export type ToolUse =
  { type: 'skill'; skill: string; ok: boolean } | { type: 'file'; place: FilePlace; file?: string; ok: boolean };
export type ToolCounts = { toolCalls: number; toolErrors: number };
export type ToolUseFolders = { folder: string; store: string | null };

type Described = { type: 'skill'; skill: string } | { type: 'file'; place: FilePlace; file?: string };

const inside = (parent: string, file: string): string | null => {
  const relative = path.relative(parent, file);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative : null;
};

const storeFile = (store: string, file: string): string => {
  const skillFile = [AGENT_SKILLS, CLAUDE_SKILLS].map((dir) => inside(path.join(store, dir), file)).find(Boolean);
  const name = (skillFile ?? path.relative(store, file)).split(path.sep).join('/');
  return STORE_FILE.test(name) ? name : INVALID_NAME;
};

// Why no name for the child's files: the title of a photo or a material can hold private text.
function placeOf(filePath: string, { folder, store }: ToolUseFolders): { place: FilePlace; file?: string } {
  const file = path.resolve(folder, filePath);
  if (store && inside(store, file)) return { place: 'skills', file: storeFile(store, file) };
  return { place: inside(folder, file) ? 'kid' : 'other' };
}

function described(block: Block, folders: ToolUseFolders): Described | null {
  if (block.name === 'Read') return { type: 'file', ...placeOf(field(block.input, 'file_path') ?? '', folders) };
  if (block.name !== 'Skill') return null;
  const skill = skillOf(block.input) ?? '';
  return { type: 'skill', skill: SKILL_NAME.test(skill) ? skill : INVALID_NAME };
}

// Why a reader per call: the result of a tool use arrives in a later event and names only the id of its tool use.
export function toolUseReader(folders: ToolUseFolders, onUse: (use: ToolUse) => void) {
  const open = new Map<string, Described | null>();
  const counts: ToolCounts = { toolCalls: 0, toolErrors: 0 };
  const started = (block: Block) => {
    if (typeof block.id !== 'string' || open.has(block.id)) return;
    counts.toolCalls++;
    open.set(block.id, described(block, folders));
  };
  const ended = (block: Block) => {
    if (typeof block.tool_use_id !== 'string' || !open.has(block.tool_use_id)) return;
    const use = open.get(block.tool_use_id);
    open.delete(block.tool_use_id);
    const ok = block.is_error !== true;
    if (!ok) counts.toolErrors++;
    if (use) onUse({ ...use, ok });
  };
  return {
    read(event: Record<string, unknown>): void {
      for (const block of blocksOf(event)) {
        if (event.type === 'assistant' && block.type === 'tool_use') started(block);
        if (event.type === 'user' && block.type === 'tool_result') ended(block);
      }
    },
    counts: (): ToolCounts => ({ ...counts }),
  };
}
