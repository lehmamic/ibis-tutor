import fs from 'node:fs';
import path from 'node:path';

import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import { grantsScripts } from '../shared/appTools.ts';
import { withScriptsNote } from '../shared/scriptsNote.ts';
import { AGENT_SKILLS } from '../skillStore.ts';
import { READ_FILE } from './codexProtocol.ts';

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n/;
const DESCRIPTION = /^description:[ \t]*(.+)$/m;
const QUOTED = /^(["'])(.*)\1$/;

const folderNote = (folder: string): string =>
  `The current folder is "${folder}". A file path in an order is relative to it. Read a file with the tool ${READ_FILE}.`;

function describe(skillFile: string): string | null {
  try {
    const frontMatter = FRONT_MATTER.exec(fs.readFileSync(skillFile, 'utf8'))?.[1] ?? '';
    return DESCRIPTION.exec(frontMatter)?.[1].trim().replace(QUOTED, '$2') ?? '';
  } catch {
    // Why silent: a folder of the store without a SKILL.md is no skill.
    return null;
  }
}

function skillLines(store: string): string[] {
  const folder = path.join(store, AGENT_SKILLS);
  const names = fs.existsSync(folder) ? fs.readdirSync(folder).sort() : [];
  return names.flatMap((name) => {
    const file = path.join(folder, name, 'SKILL.md');
    const description = describe(file);
    return description === null ? [] : [`- ${name}: ${description} (${file})`];
  });
}

// Why in the instructions: Codex loads its own skills only through a shell, which no agent gets (ADR-037).
const skillsNote = (store: string): string =>
  [
    `Skills are instructions in files. To load a skill, read its SKILL.md with the tool ${READ_FILE} and follow it. Copy its path exactly from the list: every path starts with "${path.join(store, AGENT_SKILLS)}${path.sep}". Files a skill names are relative to its folder. When an order or a skill names a skill, or one fits the work, load it before you start. These are all skills:`,
    ...skillLines(store),
  ].join('\n');

export type NotedFolders = { folder: string; store?: string };

export const withCodexNotes = (instructions: string, access: AgentAccess, { folder, store }: NotedFolders): string =>
  withScriptsNote(
    [instructions, ...(access.readFiles ? [folderNote(folder)] : []), ...(store ? [skillsNote(store)] : [])].join(
      '\n\n',
    ),
    folder,
    grantsScripts(access),
  );
