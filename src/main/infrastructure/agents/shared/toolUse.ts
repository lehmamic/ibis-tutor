import path from 'node:path';

import { SKILL_NAME } from '../../../application/abstractions/ISkillScripts.ts';
import { AGENT_SKILLS, CLAUDE_SKILLS } from '../skillStore.ts';

export const INVALID_NAME = 'invalid';
const STORE_FILE = /^[A-Za-z0-9._/-]+$/;

export type FilePlace = 'skills' | 'kid' | 'other';
export type DescribedUse = { type: 'skill'; skill: string } | { type: 'file'; place: FilePlace; file?: string };
export type ToolUse = DescribedUse & { ok: boolean };
export type ToolCounts = { toolCalls: number; toolErrors: number };
export type ToolUseFolders = { folder: string; store: string | null };
export type ToolUseReader = { read(event: Record<string, unknown>): void; counts(): ToolCounts };

const inside = (parent: string, file: string): string | null => {
  const relative = path.relative(parent, file);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative : null;
};

const storeFile = (store: string, file: string): string => {
  const skillFile = [AGENT_SKILLS, CLAUDE_SKILLS].map((dir) => inside(path.join(store, dir), file)).find(Boolean);
  const name = (skillFile ?? path.relative(store, file)).split(path.sep).join('/');
  return STORE_FILE.test(name) ? name : INVALID_NAME;
};

export const skillUse = (skill = ''): DescribedUse => ({
  type: 'skill',
  skill: SKILL_NAME.test(skill) ? skill : INVALID_NAME,
});

// Why no name for the child's files: the title of a photo or a material can hold private text.
export function fileUse(filePath: string, { folder, store }: ToolUseFolders): DescribedUse {
  const file = path.resolve(folder, filePath);
  if (store && inside(store, file)) return { type: 'file', place: 'skills', file: storeFile(store, file) };
  return { type: 'file', place: inside(folder, file) ? 'kid' : 'other' };
}

// Why open uses: the result of a tool use arrives in a later event.
export function toolUses(onUse: (use: ToolUse) => void) {
  const seen = new Set<unknown>();
  const open = new Map<unknown, DescribedUse | null>();
  const counts: ToolCounts = { toolCalls: 0, toolErrors: 0 };
  return {
    started(id: unknown, use: DescribedUse | null): void {
      if (seen.has(id)) return;
      seen.add(id);
      counts.toolCalls++;
      open.set(id, use);
    },
    ended(id: unknown, ok: boolean): void {
      if (!open.has(id)) return;
      const use = open.get(id);
      open.delete(id);
      if (!ok) counts.toolErrors++;
      if (use) onUse({ ...use, ok });
    },
    counts: (): ToolCounts => ({ ...counts }),
  };
}
